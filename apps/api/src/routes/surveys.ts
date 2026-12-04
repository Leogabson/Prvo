import { Router, type Request, type Response } from 'express';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';
import {
  createSurveySchema,
  updateSurveyStatusSchema,
  updateSurveyCopySchema,
  submitSurveyResponseSchema,
} from '@prvo/shared';
import { db } from '../db/index.js';
import { ideas, ideaVersions, surveys, surveyResponses, users } from '../db/schema.js';
import { type AuthenticatedRequest } from '../middleware/auth.js';
import { publicSurveyRateLimiter } from '../middleware/rate-limits.js';
import {
  generateSurveySlug,
  generateSurveyCopyWithAI,
  computeSurveySignalSummary,
} from '../services/surveys.js';
import { emailService } from '../services/email.js';
import { logger } from '../logger.js';

export const ideaSurveysRouter = Router({ mergeParams: true });
export const publicSurveysRouter = Router();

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
 * POST /ideas/:id/surveys
 * Creates a public validation survey for the idea.
 */
ideaSurveysRouter.post('/', async (req: AuthenticatedRequest, res: Response) => {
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

  const parseResult = createSurveySchema.safeParse(req.body ?? {});
  if (!parseResult.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid survey configuration',
      issues: parseResult.error.issues,
    });
    return;
  }

  const input = parseResult.data;
  const version = owned.currentVersion;
  const title = input.title || `${owned.idea.title} — Customer Signal Check`;

  let description = input.description ?? null;
  let questions = input.questions;

  if (!questions) {
    const generated = await generateSurveyCopyWithAI({
      title: owned.idea.title,
      problem: version?.problem || owned.idea.title,
      targetCustomer: version?.targetCustomer || 'Early adopters',
      solution: version?.solution || owned.idea.title,
      businessModelNote: version?.businessModelNote || null,
    });
    questions = generated.questions;
    if (input.description === undefined) {
      description = generated.description;
    }
  } else if (input.description === undefined) {
    description = 'Quick 60-second feedback on whether this problem matters to you.';
  }

  const slug = generateSurveySlug(owned.idea.title);

  const [created] = await db
    .insert(surveys)
    .values({
      ideaId,
      userId,
      slug,
      title,
      description,
      status: 'active',
      questions,
    })
    .returning();

  res.status(201).json({
    survey: {
      ...created,
      signalSummary: computeSurveySignalSummary(questions, []),
    },
  });
});

/**
 * GET /ideas/:id/surveys
 * Lists surveys for an idea with aggregated customer signal summaries.
 */
ideaSurveysRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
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

  const ideaSurveys = await db
    .select()
    .from(surveys)
    .where(and(eq(surveys.ideaId, ideaId), eq(surveys.userId, userId)))
    .orderBy(desc(surveys.createdAt));

  if (ideaSurveys.length === 0) {
    res.status(200).json({ surveys: [] });
    return;
  }

  const surveyIds = ideaSurveys.map((s) => s.id);
  const allResponses = await db
    .select()
    .from(surveyResponses)
    .where(inArray(surveyResponses.surveyId, surveyIds))
    .orderBy(desc(surveyResponses.createdAt));

  const bySurvey = new Map<string, typeof allResponses>();
  for (const r of allResponses) {
    const arr = bySurvey.get(r.surveyId) ?? [];
    arr.push(r);
    bySurvey.set(r.surveyId, arr);
  }

  const enriched = ideaSurveys.map((s) => {
    const responses = bySurvey.get(s.id) ?? [];
    const leads = responses
      .filter((r) => Boolean(r.respondentEmail))
      .map((r) => ({
        id: r.id,
        email: r.respondentEmail!,
        loiOptIn: r.loiOptIn,
        createdAt: r.createdAt.toISOString(),
      }));

    return {
      ...s,
      signalSummary: computeSurveySignalSummary(s.questions, responses),
      leads,
    };
  });

  res.status(200).json({ surveys: enriched });
});

/**
 * PATCH /ideas/:id/surveys/:surveyId
 * Updates survey title, description, and question prompts.
 */
ideaSurveysRouter.patch('/:surveyId', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const ideaId = getParam(req, 'id');
  const surveyId = getParam(req, 'surveyId');

  const parseResult = updateSurveyCopySchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid survey copy',
      issues: parseResult.error.issues,
    });
    return;
  }

  const [updated] = await db
    .update(surveys)
    .set({
      title: parseResult.data.title,
      description: parseResult.data.description ?? null,
      questions: parseResult.data.questions,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(surveys.id, surveyId),
        eq(surveys.ideaId, ideaId),
        eq(surveys.userId, userId),
      ),
    )
    .returning();

  if (!updated) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Survey not found' });
    return;
  }

  res.status(200).json({ survey: updated });
});

/**
 * PATCH /ideas/:id/surveys/:surveyId/status
 * Toggles survey between 'active' and 'closed'.
 */
ideaSurveysRouter.patch(
  '/:surveyId/status',
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.sub;
    const ideaId = getParam(req, 'id');
    const surveyId = getParam(req, 'surveyId');

    const parseResult = updateSurveyStatusSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid survey status',
        issues: parseResult.error.issues,
      });
      return;
    }

    const [updated] = await db
      .update(surveys)
      .set({ status: parseResult.data.status, updatedAt: new Date() })
      .where(
        and(
          eq(surveys.id, surveyId),
          eq(surveys.ideaId, ideaId),
          eq(surveys.userId, userId),
        ),
      )
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Survey not found' });
      return;
    }

    res.status(200).json({ survey: updated });
  },
);

/**
 * GET /public/surveys/:slug
 * Public endpoint returning survey definition without any user PII.
 */
publicSurveysRouter.get('/:slug', async (req: Request, res: Response) => {
  const slug = getParam(req, 'slug');
  if (!slug) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Survey not found' });
    return;
  }

  const rows = await db
    .select({
      slug: surveys.slug,
      title: surveys.title,
      description: surveys.description,
      status: surveys.status,
      questions: surveys.questions,
    })
    .from(surveys)
    .where(eq(surveys.slug, slug))
    .limit(1);

  if (rows.length === 0) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Survey not found' });
    return;
  }

  res.status(200).json({ survey: rows[0] });
});

/**
 * POST /public/surveys/:slug/responses
 * Public endpoint to submit a respondent's answers.
 */
publicSurveysRouter.post(
  '/:slug/responses',
  publicSurveyRateLimiter,
  async (req: Request, res: Response) => {
    const slug = getParam(req, 'slug');
    if (!slug) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Survey not found' });
      return;
    }

    const rows = await db
      .select()
      .from(surveys)
      .where(eq(surveys.slug, slug))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Survey not found' });
      return;
    }

    const survey = rows[0]!;
    if (survey.status !== 'active') {
      res.status(409).json({
        error: 'SURVEY_CLOSED',
        message: 'This survey is no longer accepting responses.',
      });
      return;
    }

    const parseResult = submitSurveyResponseSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid survey response',
        issues: parseResult.error.issues,
      });
      return;
    }

    const { answers, respondentEmail, loiOptIn } = parseResult.data;

    // Verify required questions are answered
    for (const q of survey.questions) {
      if (q.required) {
        const val = answers[q.id];
        if (val === undefined || val === null || String(val).trim().length === 0) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: `Please answer the required question: "${q.prompt}"`,
          });
          return;
        }
      }
    }

    const trimmedEmail =
      respondentEmail && respondentEmail.length > 0 ? respondentEmail : null;

    await db.insert(surveyResponses).values({
      surveyId: survey.id,
      answers,
      respondentEmail: trimmedEmail,
      loiOptIn: Boolean(loiOptIn),
    });

    if (trimmedEmail) {
      void (async () => {
        try {
          const [ownerRows, ideaRows] = await Promise.all([
            db.select({ email: users.email }).from(users).where(eq(users.id, survey.userId)).limit(1),
            db.select({ title: ideas.title }).from(ideas).where(eq(ideas.id, survey.ideaId)).limit(1),
          ]);
          const ownerEmail = ownerRows[0]?.email;
          if (ownerEmail) {
            await emailService.sendNewLeadNotification({
              to: ownerEmail,
              ideaTitle: ideaRows[0]?.title || survey.title,
              source: 'survey',
              leadEmail: trimmedEmail,
              note: loiOptIn ? 'Opted in for early pilot / LOI' : null,
            });
          }
        } catch (err) {
          logger.warn({ err, surveyId: survey.id }, 'Failed to dispatch survey lead email');
        }
      })();
    }

    res.status(201).json({
      message: 'Thank you — your feedback has been recorded.',
    });
  },
);
