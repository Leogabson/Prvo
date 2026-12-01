import crypto from 'crypto';
import { z } from 'zod';
import type { SurveyQuestion, SurveySignalSummary } from '@prvo/shared';
import { createLLMService, type LLMService } from './llm.js';
import { logger } from '../logger.js';

export function generateSurveySlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'idea';
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base}-${suffix}`;
}

export function buildDefaultSurveyQuestions(idea: {
  title: string;
  problem: string;
  targetCustomer: string;
  businessModelNote?: string | null;
}): SurveyQuestion[] {
  const priceHint = idea.businessModelNote ? ` (${idea.businessModelNote})` : '';
  return [
    {
      id: 'q_frequency',
      prompt: `How often do you run into the challenge that ${idea.title} is trying to solve?`,
      type: 'single_choice',
      required: true,
      options: ['Daily', 'Weekly', 'Monthly', 'Rarely or never'],
    },
    {
      id: 'q_severity',
      prompt: `How severely does the lack of a solution like ${idea.title} slow you down or cost you today? (1 = minor annoyance, 5 = critical blocker)`,
      type: 'rating_1_5',
      required: true,
    },
    {
      id: 'q_wtp',
      prompt: `Would you pay for a reliable solution like ${idea.title}${priceHint}?`,
      type: 'single_choice',
      required: true,
      options: ['Yes, I would pay now', 'Maybe, depending on pricing', 'No, not a priority'],
    },
    {
      id: 'q_feedback',
      prompt: 'What is the single biggest frustration with how you handle this today?',
      type: 'text',
      required: false,
    },
  ];
}

const aiSurveyCopySchema = z.object({
  description: z.string().min(10).max(300),
  frequencyPrompt: z.string().min(10).max(260),
  severityPrompt: z.string().min(10).max(260),
  wtpPrompt: z.string().min(10).max(260),
  feedbackPrompt: z.string().min(10).max(260),
});

/**
 * Uses Gemini fast model to refine the founder's raw problem statement into
 * crisp, natural, respondent-facing survey questions (no mid-sentence truncation).
 */
export async function generateSurveyCopyWithAI(
  idea: {
    title: string;
    problem: string;
    targetCustomer: string;
    solution: string;
    businessModelNote?: string | null;
  },
  llm?: LLMService,
): Promise<{ description: string; questions: SurveyQuestion[] }> {
  const fallbackQuestions = buildDefaultSurveyQuestions(idea);
  const fallbackDescription =
    'Quick 60-second feedback on whether this problem matters to you.';

  try {
    const service = llm ?? createLLMService();
    if (service.providerName === 'mock-gemini') {
      return { description: fallbackDescription, questions: fallbackQuestions };
    }

    const { data } = await service.generateJSON(
      {
        model: service.fastModel,
        temperature: 0.3,
        systemPrompt: `You write concise, plainspoken customer discovery survey questions.
Rules:
- Never paste or truncate the founder's raw paragraph with "...".
- Distill the core pain into a single clear, natural question a busy customer can answer in 5 seconds.
- Return ONLY valid JSON matching the requested fields.`,
        userPrompt: `Product: ${idea.title}
Target Customer: ${idea.targetCustomer}
Founder's Problem Statement: ${idea.problem}
Proposed Solution: ${idea.solution}
Pricing Note: ${idea.businessModelNote || 'Not specified'}

Return JSON:
{
  "description": "1 short inviting sentence for the survey header",
  "frequencyPrompt": "Natural question asking how often they experience this specific pain (no quotes, no ellipsis)",
  "severityPrompt": "Explicit 1-5 rating question naming the exact friction or workaround they deal with today, ending with '(1 = minor annoyance, 5 = critical blocker)'",
  "wtpPrompt": "Natural question asking if they would pay for this solution (include pricing cleanly if relevant)",
  "feedbackPrompt": "Specific open-ended question about their biggest frustration with their current workaround"
}`,
      },
      aiSurveyCopySchema,
    );

    const questions: SurveyQuestion[] = [
      {
        ...fallbackQuestions[0]!,
        prompt: data.frequencyPrompt,
      },
      {
        ...fallbackQuestions[1]!,
        prompt: data.severityPrompt.includes('1 =')
          ? data.severityPrompt
          : `${data.severityPrompt} (1 = minor annoyance, 5 = critical blocker)`,
      },
      {
        ...fallbackQuestions[2]!,
        prompt: data.wtpPrompt,
      },
      {
        ...fallbackQuestions[3]!,
        prompt: data.feedbackPrompt,
      },
    ];

    return { description: data.description, questions };
  } catch (err) {
    logger.warn({ err }, 'AI survey copy generation failed; falling back to default questions');
    return { description: fallbackDescription, questions: fallbackQuestions };
  }
}

export function computeSurveySignalSummary(
  questions: SurveyQuestion[],
  responses: ReadonlyArray<{
    answers: Record<string, string | number>;
    loiOptIn: boolean;
  }>,
): SurveySignalSummary {
  const responseCount = responses.length;
  const loiCount = responses.filter((r) => r.loiOptIn).length;

  let painSum = 0;
  let painCount = 0;
  let wtpPositive = 0;
  let wtpAnswered = 0;
  const recentFeedback: string[] = [];

  const textQuestionIds = new Set(
    questions.filter((q) => q.type === 'text' || q.id === 'q_feedback').map((q) => q.id),
  );

  for (const r of responses) {
    for (const qId of textQuestionIds) {
      const val = r.answers[qId];
      if (typeof val === 'string' && val.trim().length > 0) {
        recentFeedback.push(val.trim().slice(0, 300));
      }
    }
  }

  const questionBreakdowns = questions.map((q) => {
    const counts: Record<string, number> = {};
    let totalAnswers = 0;

    for (const r of responses) {
      const val = r.answers[q.id];
      if (val === undefined || val === null || val === '') continue;
      totalAnswers += 1;

      const strKey = String(val);
      counts[strKey] = (counts[strKey] || 0) + 1;

      if (q.id === 'q_severity' || q.type === 'rating_1_5') {
        const num = Number(val);
        if (!Number.isNaN(num) && num >= 1 && num <= 5) {
          painSum += num;
          painCount += 1;
        }
      }

      if (q.id === 'q_wtp') {
        wtpAnswered += 1;
        const lower = strKey.toLowerCase();
        if (lower.startsWith('yes')) {
          wtpPositive += 1;
        }
      }
    }

    return {
      questionId: q.id,
      prompt: q.prompt,
      totalAnswers,
      counts,
    };
  });

  const avgPainRating =
    painCount > 0 ? Math.round((painSum / painCount) * 10) / 10 : null;
  const willingToPayRate =
    wtpAnswered > 0 ? Math.round((wtpPositive / wtpAnswered) * 100) : null;

  return {
    responseCount,
    loiCount,
    avgPainRating,
    willingToPayRate,
    recentFeedback: recentFeedback.slice(-10).reverse(),
    questionBreakdowns,
  };
}
