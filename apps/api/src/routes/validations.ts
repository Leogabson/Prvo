import { Router, type Response } from 'express';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';
import { triggerValidationSchema, type SurveySignalSummary, type SmokeTestMetrics } from '@prvo/shared';
import { db } from '../db/index.js';
import {
  ideas,
  ideaVersions,
  ideaValidations,
  surveys,
  surveyResponses,
  smokeTests,
  smokeTestLeads,
} from '../db/schema.js';
import { type AuthenticatedRequest } from '../middleware/auth.js';
import { validationRateLimiter } from '../middleware/rate-limits.js';
import { createLLMService, LLMServiceError } from '../services/llm.js';
import { ValidationService } from '../services/validation.js';
import { computeSurveySignalSummary } from '../services/surveys.js';
import { computeSmokeTestMetrics } from '../services/smoke-tests.js';
import { logger } from '../logger.js';

export const validationsRouter = Router({ mergeParams: true });

function getParam(req: AuthenticatedRequest, key: string): string {
  const val = req.params[key];
  return typeof val === 'string' ? val : '';
}

async function getOwnedIdeaWithCurrentVersion(ideaId: string, userId: string) {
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
 * POST /ideas/:id/validations
 * Triggers an AI-assisted validation run on the idea's current version.
 */
validationsRouter.post(
  '/',
  validationRateLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.sub;
    const ideaId = getParam(req, 'id');
    if (!ideaId) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
      return;
    }

    const owned = await getOwnedIdeaWithCurrentVersion(ideaId, userId);
    if (!owned) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
      return;
    }

    if (!owned.currentVersion) {
      res.status(400).json({
        error: 'MISSING_VERSION',
        message: 'Idea has no current version to validate',
      });
      return;
    }

    const parseResult = triggerValidationSchema.safeParse(req.body ?? {});
    if (!parseResult.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid validation request parameters',
        issues: parseResult.error.issues,
      });
      return;
    }

    const llmService = createLLMService();
    const validationService = new ValidationService(llmService);

    const [createdRun] = await db
      .insert(ideaValidations)
      .values({
        ideaId,
        ideaVersionId: owned.currentVersion.id,
        userId,
        status: 'running',
        modelUsed: llmService.defaultModel,
      })
      .returning();

    try {
      // Gather any real customer survey signal for this idea
      let surveySignal: SurveySignalSummary | null = null;
      const ideaSurveys = await db
        .select()
        .from(surveys)
        .where(eq(surveys.ideaId, ideaId))
        .orderBy(desc(surveys.createdAt));

      if (ideaSurveys.length > 0) {
        const latestSurvey = ideaSurveys[0]!;
        const responses = await db
          .select()
          .from(surveyResponses)
          .where(inArray(surveyResponses.surveyId, ideaSurveys.map((s) => s.id)));
        if (responses.length > 0) {
          surveySignal = computeSurveySignalSummary(latestSurvey.questions, responses);
        }
      }

      // Gather any landing-page smoke-test conversion metrics
      let smokeTestMetrics: SmokeTestMetrics | null = null;
      const ideaSmokeTests = await db
        .select()
        .from(smokeTests)
        .where(eq(smokeTests.ideaId, ideaId))
        .orderBy(desc(smokeTests.createdAt));

      if (ideaSmokeTests.length > 0) {
        const totalViews = ideaSmokeTests.reduce((acc, s) => acc + s.views, 0);
        const totalClicks = ideaSmokeTests.reduce((acc, s) => acc + s.ctaClicks, 0);
        const leadRows = await db
          .select({ id: smokeTestLeads.id })
          .from(smokeTestLeads)
          .where(inArray(smokeTestLeads.smokeTestId, ideaSmokeTests.map((s) => s.id)));
        smokeTestMetrics = computeSmokeTestMetrics(totalViews, totalClicks, leadRows.length);
      }

      const { report, modelUsed } = await validationService.validateIdeaVersion(
        owned.currentVersion,
        parseResult.data,
        surveySignal,
        smokeTestMetrics,
      );

      const [completedRun] = await db
        .update(ideaValidations)
        .set({
          status: 'completed',
          modelUsed,
          compositeScore: report.compositeScore,
          verdictTier: report.verdictTier,
          verdictLabel: report.verdictLabel,
          confidence: report.confidence,
          report,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(ideaValidations.id, createdRun!.id))
        .returning();

      res.status(201).json({ validation: completedRun });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Validation synthesis failed';
      const statusCode = err instanceof LLMServiceError ? err.statusCode : 502;

      logger.error({ err, ideaId, validationId: createdRun?.id }, 'Idea validation failed');

      const [failedRun] = await db
        .update(ideaValidations)
        .set({
          status: 'failed',
          errorMessage: message,
          updatedAt: new Date(),
        })
        .where(eq(ideaValidations.id, createdRun!.id))
        .returning();

      res.status(statusCode).json({
        error: 'LLM_VALIDATION_FAILED',
        message,
        validation: failedRun,
      });
    }
  },
);

/**
 * GET /ideas/:id/validations
 * Lists all validation runs for an idea, newest first.
 */
validationsRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const ideaId = getParam(req, 'id');
  if (!ideaId) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const owned = await getOwnedIdeaWithCurrentVersion(ideaId, userId);
  if (!owned) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const validations = await db
    .select()
    .from(ideaValidations)
    .where(and(eq(ideaValidations.ideaId, ideaId), eq(ideaValidations.userId, userId)))
    .orderBy(desc(ideaValidations.createdAt));

  res.status(200).json({ validations });
});

/**
 * GET /ideas/:id/validations/:validationId
 * Fetches a single validation run by ID.
 */
validationsRouter.get('/:validationId', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;
  const ideaId = getParam(req, 'id');
  const validationId = getParam(req, 'validationId');
  if (!ideaId || !validationId) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Validation not found' });
    return;
  }

  const owned = await getOwnedIdeaWithCurrentVersion(ideaId, userId);
  if (!owned) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Idea not found' });
    return;
  }

  const rows = await db
    .select()
    .from(ideaValidations)
    .where(
      and(
        eq(ideaValidations.id, validationId),
        eq(ideaValidations.ideaId, ideaId),
        eq(ideaValidations.userId, userId),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Validation not found' });
    return;
  }

  res.status(200).json({ validation: rows[0] });
});
