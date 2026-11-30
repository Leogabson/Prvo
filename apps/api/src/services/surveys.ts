import crypto from 'crypto';
import type { SurveyQuestion, SurveySignalSummary } from '@prvo/shared';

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
      prompt: `How often do you encounter this issue: "${idea.problem.slice(0, 120)}${idea.problem.length > 120 ? '...' : ''}"?`,
      type: 'single_choice',
      required: true,
      options: ['Daily', 'Weekly', 'Monthly', 'Rarely or never'],
    },
    {
      id: 'q_severity',
      prompt: 'How painful is your current workaround? (1 = minor annoyance, 5 = critical blocker)',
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
