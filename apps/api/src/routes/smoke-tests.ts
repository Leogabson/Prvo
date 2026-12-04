import { Router, type Request, type Response } from 'express';
import { eq, and, isNull, desc, inArray, sql } from 'drizzle-orm';
import {
  createSmokeTestSchema,
  updateSmokeTestStatusSchema,
  updateSmokeTestContentSchema,
  submitSmokeLeadSchema,
} from '@prvo/shared';
import { db } from '../db/index.js';
import { ideas, ideaVersions, smokeTests, smokeTestLeads, users } from '../db/schema.js';
import { type AuthenticatedRequest } from '../middleware/auth.js';
import { publicSurveyRateLimiter } from '../middleware/rate-limits.js';
import {
  generateSmokeTestSlug,
  generateSmokeTestCopyWithAI,
  computeSmokeTestMetrics,
} from '../services/smoke-tests.js';
import { emailService } from '../services/email.js';
import { logger } from '../logger.js';

export const ideaSmokeTestsRouter = Router({ mergeParams: true });
export const publicSmokeTestsRouter = Router();

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return typeof val === 'string' ? val : '';
}

async function getOwnedIdeaWithVersion(ideaId: string, userId: string) {
  const ideaRows = await db
    .select()
    .from(ideas)
    .where(and(eq(ideas.id, ideaId), eq(ideas.userId, userId), isNull(ideas.deletedAt)))
    .limit(1);

  if (ideaRows.length === 0) return null;
  const idea = ideaRows[0]!;

  let currentVersion = null;
  if (idea.currentVersionId) {
    const versionRows = await db
      .select()
      .from(ideaVersions)
      .where(eq(ideaVersions.id, idea.currentVersionId))
      .limit(1);
    currentVersion = versionRows[0] || null;
  }

  return { idea, currentVersion };
}

/**
 * POST /ideas/:id/smoke-tests
 * Creates a landing-page smoke test for an idea.
 */
ideaSmokeTestsRouter.post('/', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const ideaId = getParam(req, 'id');
  if (!ideaId) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const owned = await getOwnedIdeaWithVersion(ideaId, userId);
  if (!owned) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const parseResult = createSmokeTestSchema.safeParse(req.body ?? {});
  if (!parseResult.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid smoke test configuration',
      issues: parseResult.error.issues,
    });
    return;
  }

  const version = owned.currentVersion;
  const defaults = await generateSmokeTestCopyWithAI({
    title: owned.idea.title,
    problem: version?.problem || owned.idea.title,
    targetCustomer: version?.targetCustomer || 'Early adopters',
    solution: version?.solution || owned.idea.title,
    businessModelNote: version?.businessModelNote || null,
  });

  const input = parseResult.data;
  const content = {
    ...defaults,
    ...(input.headline ? { headline: input.headline } : {}),
    ...(input.subheadline ? { subheadline: input.subheadline } : {}),
    ...(input.ctaLabel ? { ctaLabel: input.ctaLabel } : {}),
    ...(input.priceAnchor !== undefined ? { priceAnchor: input.priceAnchor } : {}),
  };

  const slug = generateSmokeTestSlug(owned.idea.title);

  const [created] = await db
    .insert(smokeTests)
    .values({
      ideaId,
      userId,
      slug,
      status: 'active',
      content,
    })
    .returning();

  res.status(201).json({
    smokeTest: {
      ...created,
      metrics: computeSmokeTestMetrics(0, 0, 0),
    },
  });
});

/**
 * GET /ideas/:id/smoke-tests
 * Lists smoke tests for an idea with conversion metrics.
 */
ideaSmokeTestsRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const ideaId = getParam(req, 'id');
  if (!ideaId) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const owned = await getOwnedIdeaWithVersion(ideaId, userId);
  if (!owned) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const rows = await db
    .select()
    .from(smokeTests)
    .where(and(eq(smokeTests.ideaId, ideaId), eq(smokeTests.userId, userId)))
    .orderBy(desc(smokeTests.createdAt));

  if (rows.length === 0) {
    res.status(200).json({ smokeTests: [] });
    return;
  }

  const ids = rows.map((r) => r.id);
  const leadRows = await db
    .select({
      id: smokeTestLeads.id,
      smokeTestId: smokeTestLeads.smokeTestId,
      email: smokeTestLeads.email,
      name: smokeTestLeads.name,
      note: smokeTestLeads.note,
      createdAt: smokeTestLeads.createdAt,
    })
    .from(smokeTestLeads)
    .where(inArray(smokeTestLeads.smokeTestId, ids))
    .orderBy(desc(smokeTestLeads.createdAt));

  const leadsByTest = new Map<string, typeof leadRows>();
  for (const lead of leadRows) {
    const arr = leadsByTest.get(lead.smokeTestId) ?? [];
    arr.push(lead);
    leadsByTest.set(lead.smokeTestId, arr);
  }

  const enriched = rows.map((row) => {
    const testLeads = leadsByTest.get(row.id) ?? [];
    return {
      ...row,
      metrics: computeSmokeTestMetrics(
        row.views,
        row.ctaClicks,
        testLeads.length,
      ),
      leads: testLeads.map((l) => ({
        id: l.id,
        email: l.email,
        name: l.name,
        note: l.note,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  });

  res.status(200).json({ smokeTests: enriched });
});

/**
 * PATCH /ideas/:id/smoke-tests/:smokeTestId
 * Updates smoke-test landing page copy (headline, subheadline, valueProps, CTA, priceAnchor).
 */
ideaSmokeTestsRouter.patch('/:smokeTestId', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const ideaId = getParam(req, 'id');
  const smokeTestId = getParam(req, 'smokeTestId');

  const parseResult = updateSmokeTestContentSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid landing-page copy',
      issues: parseResult.error.issues,
    });
    return;
  }

  const [updated] = await db
    .update(smokeTests)
    .set({
      content: parseResult.data,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(smokeTests.id, smokeTestId),
        eq(smokeTests.ideaId, ideaId),
        eq(smokeTests.userId, userId),
      ),
    )
    .returning();

  if (!updated) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Smoke test not found' });
    return;
  }

  res.status(200).json({ smokeTest: updated });
});

/**
 * PATCH /ideas/:id/smoke-tests/:smokeTestId/status
 * Toggles smoke test between 'active' and 'paused'.
 */
ideaSmokeTestsRouter.patch(
  '/:smokeTestId/status',
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.sub;
    const ideaId = getParam(req, 'id');
    const smokeTestId = getParam(req, 'smokeTestId');

    const parseResult = updateSmokeTestStatusSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid status',
        issues: parseResult.error.issues,
      });
      return;
    }

    const [updated] = await db
      .update(smokeTests)
      .set({ status: parseResult.data.status, updatedAt: new Date() })
      .where(
        and(
          eq(smokeTests.id, smokeTestId),
          eq(smokeTests.ideaId, ideaId),
          eq(smokeTests.userId, userId),
        ),
      )
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Smoke test not found' });
      return;
    }

    res.status(200).json({ smokeTest: updated });
  },
);

/**
 * GET /public/smoke-tests/:slug
 */
publicSmokeTestsRouter.get('/:slug', async (req: Request, res: Response) => {
  const slug = getParam(req, 'slug');
  if (!slug) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Page not found' });
    return;
  }

  const rows = await db
    .select({
      slug: smokeTests.slug,
      status: smokeTests.status,
      content: smokeTests.content,
    })
    .from(smokeTests)
    .where(eq(smokeTests.slug, slug))
    .limit(1);

  if (rows.length === 0) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Page not found' });
    return;
  }

  res.status(200).json({ smokeTest: rows[0] });
});

/**
 * POST /public/smoke-tests/:slug/view
 */
publicSmokeTestsRouter.post('/:slug/view', async (req: Request, res: Response) => {
  const slug = getParam(req, 'slug');
  if (!slug) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Page not found' });
    return;
  }

  await db
    .update(smokeTests)
    .set({ views: sql`${smokeTests.views} + 1` })
    .where(and(eq(smokeTests.slug, slug), eq(smokeTests.status, 'active')));

  res.status(200).json({ recorded: true });
});

/**
 * POST /public/smoke-tests/:slug/cta-click
 */
publicSmokeTestsRouter.post('/:slug/cta-click', async (req: Request, res: Response) => {
  const slug = getParam(req, 'slug');
  if (!slug) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Page not found' });
    return;
  }

  await db
    .update(smokeTests)
    .set({ ctaClicks: sql`${smokeTests.ctaClicks} + 1` })
    .where(and(eq(smokeTests.slug, slug), eq(smokeTests.status, 'active')));

  res.status(200).json({ recorded: true });
});

/**
 * POST /public/smoke-tests/:slug/leads
 */
publicSmokeTestsRouter.post(
  '/:slug/leads',
  publicSurveyRateLimiter,
  async (req: Request, res: Response) => {
    const slug = getParam(req, 'slug');
    if (!slug) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Page not found' });
      return;
    }

    const rows = await db
      .select()
      .from(smokeTests)
      .where(eq(smokeTests.slug, slug))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Page not found' });
      return;
    }

    const test = rows[0]!;
    if (test.status !== 'active') {
      res.status(409).json({
        error: 'SMOKE_TEST_PAUSED',
        message: 'This early-access page is currently paused.',
      });
      return;
    }

    const parseResult = submitSmokeLeadSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please enter a valid email address.',
        issues: parseResult.error.issues,
      });
      return;
    }

    await db.insert(smokeTestLeads).values({
      smokeTestId: test.id,
      email: parseResult.data.email,
      name: parseResult.data.name || null,
      note: parseResult.data.note || null,
    });

    // Notify idea owner asynchronously (never fail lead capture if email fails)
    void (async () => {
      try {
        const [ownerRows, ideaRows] = await Promise.all([
          db.select({ email: users.email }).from(users).where(eq(users.id, test.userId)).limit(1),
          db.select({ title: ideas.title }).from(ideas).where(eq(ideas.id, test.ideaId)).limit(1),
        ]);
        const ownerEmail = ownerRows[0]?.email;
        if (ownerEmail) {
          await emailService.sendNewLeadNotification({
            to: ownerEmail,
            ideaTitle: ideaRows[0]?.title || test.content.headline,
            source: 'smoke_test',
            leadEmail: parseResult.data.email,
            leadName: parseResult.data.name || null,
            note: parseResult.data.note || null,
          });
        }
      } catch (err) {
        logger.warn({ err, smokeTestId: test.id }, 'Failed to dispatch smoke-test lead email');
      }
    })();

    res.status(201).json({
      message: 'You are on the early-access list.',
    });
  },
);
