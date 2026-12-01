import crypto from 'crypto';
import { smokeTestContentSchema, type SmokeTestContent, type SmokeTestMetrics } from '@prvo/shared';
import { createLLMService, type LLMService } from './llm.js';
import { logger } from '../logger.js';

export function generateSmokeTestSlug(title: string): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'launch';
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base}-${suffix}`;
}

function firstSentence(text: string, maxLen: number): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  const periodIdx = clean.indexOf('.');
  if (periodIdx > 15 && periodIdx < maxLen) {
    return clean.slice(0, periodIdx + 1);
  }
  if (clean.length <= maxLen) return clean;
  const trimmed = clean.slice(0, maxLen);
  const lastSpace = trimmed.lastIndexOf(' ');
  return (lastSpace > 20 ? trimmed.slice(0, lastSpace) : trimmed) + '.';
}

export function buildDefaultSmokeTestContent(idea: {
  title: string;
  problem: string;
  targetCustomer: string;
  solution: string;
  businessModelNote?: string | null;
}): SmokeTestContent {
  return {
    headline: idea.title,
    subheadline: firstSentence(idea.solution, 220),
    valueProps: [
      {
        title: 'Built for your workflow',
        description: `Designed for ${firstSentence(idea.targetCustomer, 120)}`,
      },
      {
        title: 'Eliminate the bottleneck',
        description: firstSentence(idea.problem, 160),
      },
      {
        title: 'Fast pilot onboarding',
        description: 'Join the early-access list to test the first release and shape the roadmap.',
      },
    ],
    ctaLabel: 'Request Early Access',
    priceAnchor: idea.businessModelNote || null,
  };
}

/**
 * Uses Gemini fast model to generate crisp, conversion-ready landing-page copy
 * from the founder's idea brief. Falls back cleanly to buildDefaultSmokeTestContent.
 */
export async function generateSmokeTestCopyWithAI(
  idea: {
    title: string;
    problem: string;
    targetCustomer: string;
    solution: string;
    businessModelNote?: string | null;
  },
  llm?: LLMService,
): Promise<SmokeTestContent> {
  const fallback = buildDefaultSmokeTestContent(idea);

  try {
    const service = llm ?? createLLMService();
    if (service.providerName === 'mock-gemini') {
      return fallback;
    }

    const { data } = await service.generateJSON(
      {
        model: service.fastModel,
        temperature: 0.35,
        systemPrompt: `You write clear, credible, no-hype landing-page copy for early-access startup validation tests.
Rules:
- Never copy-paste or truncate raw paragraphs with "...".
- Write complete, punchy sentences tailored to the target buyer.
- Return ONLY valid JSON matching the schema.`,
        userPrompt: `Product: ${idea.title}
Target Customer: ${idea.targetCustomer}
Problem: ${idea.problem}
Solution: ${idea.solution}
Pricing Note: ${idea.businessModelNote || 'Not specified'}

Return JSON:
{
  "headline": "Sharp benefit-driven headline (max 90 chars)",
  "subheadline": "1-2 clear sentences explaining what it does and who it is for",
  "valueProps": [
    { "title": "Short title 1", "description": "1 concise sentence" },
    { "title": "Short title 2", "description": "1 concise sentence" },
    { "title": "Short title 3", "description": "1 concise sentence" }
  ],
  "ctaLabel": "Short action CTA like Request Early Access or Join Pilot",
  "priceAnchor": ${idea.businessModelNote ? `"${idea.businessModelNote.slice(0, 100)}"` : 'null'}
}`,
      },
      smokeTestContentSchema,
    );

    return data;
  } catch (err) {
    logger.warn({ err }, 'AI smoke-test copy generation failed; falling back to defaults');
    return fallback;
  }
}

export function computeSmokeTestMetrics(
  views: number,
  ctaClicks: number,
  leadsCount: number,
): SmokeTestMetrics {
  const conversionRate =
    views > 0 ? Math.round((leadsCount / views) * 1000) / 10 : null;
  return {
    views,
    ctaClicks,
    leadsCount,
    conversionRate,
  };
}
