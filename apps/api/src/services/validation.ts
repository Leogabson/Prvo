import { z } from 'zod';
import {
  PILLAR_DEFINITIONS,
  PILLAR_KEYS,
  CONFIDENCE_LEVELS,
  computeCompositeScore,
  getVerdictTier,
  getVerdictLabel,
  type PillarKey,
  type ValidationReport,
  type TriggerValidationInput,
  type EvidenceSource,
  type SurveySignalSummary,
  type SmokeTestMetrics,
} from '@prvo/shared';
import { createLLMService, type LLMService } from './llm.js';
import { createSearchService, type SearchService } from './search.js';
import { logger } from '../logger.js';

/**
 * Raw structured JSON schema expected from the LLM before deterministic score aggregation.
 */
export const llmValidationOutputSchema = z.object({
  verdictLabel: z.string().min(1).max(80).optional(),
  verdictSummary: z.string().min(1).max(1500),
  leadAnalystNote: z.string().min(1).max(1000),
  confidence: z.enum(CONFIDENCE_LEVELS).default('preliminary'),
  confidenceNote: z.string().min(1).max(500),
  pillars: z
    .array(
      z.object({
        key: z.enum(PILLAR_KEYS),
        score: z.number().min(0).max(100),
        signal: z.string().min(1).max(120),
        observation: z.string().min(1).max(1000),
        risks: z.array(z.string().min(1)).max(5).default([]),
        recommendations: z.array(z.string().min(1)).max(5).default([]),
      }),
    )
    .min(6)
    .max(6),
  keyRisks: z.array(z.string().min(1)).min(1).max(6),
  nextSteps: z.array(z.string().min(1)).min(1).max(6),
});

export interface IdeaVersionInput {
  title: string;
  problem: string;
  targetCustomer: string;
  solution: string;
  businessModel: string;
  businessModelNote?: string | null;
  stage: string;
  industry: string;
  industryOther?: string | null;
  region: string;
  versionNumber: number;
}

const SYSTEM_PROMPT = `You are Prvo's Lead Venture Validation Analyst.
Your editorial voice is unsentimental, rigorous, plainspoken, and analytical — like a broadsheet investigative analyst, never a cheerleader.
No hype, no flattery, no vague encouragement. Identify real structural risks, buyer friction, unit economic boundaries, and missing evidence.

You must evaluate the startup idea across ALL 6 Prvo pillars (0-100 integer score each):
1. problem_severity (weight 20%): Depth of pain, urgency of workaround replacement
2. market_size (weight 15%): Addressable headroom & organic velocity
3. competition (weight 15%): Moat defensibility against incumbents and commoditized LLMs
4. demand_signal (weight 25%): Observable commercial friction, LOIs, deposits, and unprompted inquiries
5. feasibility (weight 10%): Technical barrier, regulatory scrutiny, unit economic boundaries
6. business_model (weight 15%): Willingness to pay, payback timeline, retention durability

Rules:
- Because this evaluation is based on AI synthesis of the founder's brief without live customer telemetry, set "confidence" to "preliminary" unless the brief explicitly cites concrete empirical evidence (LOIs, paid pilots, revenue).
- For each pillar, provide a concise monospace-style "signal" metric string (e.g. "P_URGENCY = 0.72", "COMP_DENSITY = HIGH", "EVIDENCE = 0 LOIs").
- Return ONLY valid JSON matching the exact schema requested.`;

function buildUserPrompt(
  version: IdeaVersionInput,
  options?: TriggerValidationInput,
  evidenceSources: EvidenceSource[] = [],
  surveySignal?: SurveySignalSummary | null,
  smokeTestMetrics?: SmokeTestMetrics | null,
): string {
  const industryLabel =
    version.industry === 'other' && version.industryOther
      ? version.industryOther
      : version.industry;

  const focusSection =
    options?.focusPillars && options.focusPillars.length > 0
      ? `\nFounder Focus Pillars (pay extra analytical attention to these, while still scoring all 6): ${options.focusPillars.join(', ')}`
      : '';

  const notesSection = options?.notes
    ? `\nAdditional Founder Context / Notes: ${options.notes}`
    : '';

  const evidenceSection =
    evidenceSources.length > 0
      ? `\n\nLive Web Market & Competitor Evidence (retrieved via web search — cite relevant facts/URLs in observations where helpful):\n${evidenceSources
          .map(
            (src, i) =>
              `[${i + 1}] ${src.title} (${src.url})\n    Snippet: ${src.snippet.slice(0, 350)}`,
          )
          .join('\n')}`
      : '';

  const feedbackQuotes =
    surveySignal?.recentFeedback && surveySignal.recentFeedback.length > 0
      ? `\n- Respondent qualitative frustrations:\n${surveySignal.recentFeedback
          .slice(0, 8)
          .map((q) => `  • "${q}"`)
          .join('\n')}`
      : '';

  const surveySection =
    surveySignal && surveySignal.responseCount > 0
      ? `\n\nReal Customer Survey Signal (${surveySignal.responseCount} respondent(s) from Prvo public validation survey — factor this directly into the "demand_signal" and "problem_severity" pillars and set "confidence" to "${
          surveySignal.responseCount >= 20 || surveySignal.loiCount >= 5
            ? 'high'
            : surveySignal.responseCount >= 5
            ? 'medium'
            : 'low'
        }"):\n- Total responses: ${surveySignal.responseCount}\n- Early-access / LOI opt-ins: ${surveySignal.loiCount}\n- Average pain rating (1-5): ${surveySignal.avgPainRating ?? 'N/A'}\n- Immediate willingness to pay rate: ${surveySignal.willingToPayRate !== null ? `${surveySignal.willingToPayRate}%` : 'N/A'}${feedbackQuotes}`
      : '';

  const smokeTestSection =
    smokeTestMetrics && (smokeTestMetrics.views > 0 || smokeTestMetrics.leadsCount > 0)
      ? `\n\nLanding-Page Smoke Test Traction (live visitor-to-lead conversion — factor into "demand_signal"):\n- Page views: ${smokeTestMetrics.views}\n- CTA clicks: ${smokeTestMetrics.ctaClicks}\n- Waitlist / Pilot leads: ${smokeTestMetrics.leadsCount}\n- Visitor-to-lead conversion rate: ${smokeTestMetrics.conversionRate !== null ? `${smokeTestMetrics.conversionRate}%` : 'N/A'}`
      : '';

  return `Evaluate the following startup idea (Version ${version.versionNumber}):

Title: ${version.title}
Stage: ${version.stage}
Industry: ${industryLabel}
Target Region: ${version.region}
Business Model: ${version.businessModel}${version.businessModelNote ? ` (${version.businessModelNote})` : ''}

Customer Problem:
${version.problem}

Target Customer:
${version.targetCustomer}

Proposed Solution:
${version.solution}${focusSection}${notesSection}${evidenceSection}${surveySection}${smokeTestSection}

Return a JSON object with:
{
  "verdictLabel": "short 2-4 word verdict label",
  "verdictSummary": "2-3 sentence unsentimental editorial assessment",
  "leadAnalystNote": "1-2 sentence concrete next-step directive",
  "confidence": "preliminary" | "low" | "medium" | "high",
  "confidenceNote": "1 sentence explaining evidence basis",
  "pillars": [
    {
      "key": "problem_severity" | "market_size" | "competition" | "demand_signal" | "feasibility" | "business_model",
      "score": 0-100,
      "signal": "SHORT_METRIC = VALUE",
      "observation": "1-2 sentence analytical observation",
      "risks": ["1-3 specific risks"],
      "recommendations": ["1-3 concrete proof steps"]
    }
  ],
  "keyRisks": ["3-5 overarching risks"],
  "nextSteps": ["3-5 concrete validation actions before building"]
}`;
}

export class ValidationService {
  private readonly llm: LLMService;
  private readonly search: SearchService;

  constructor(llm?: LLMService, search?: SearchService) {
    this.llm = llm ?? createLLMService();
    this.search = search ?? createSearchService();
  }

  private async gatherMarketEvidence(version: IdeaVersionInput): Promise<EvidenceSource[]> {
    const industryLabel =
      version.industry === 'other' && version.industryOther
        ? version.industryOther
        : version.industry.replace(/_/g, ' ');

    const competitorQuery = `${version.title} ${industryLabel} competitors alternatives pricing`;
    const marketQuery = `${version.problem.slice(0, 120)} ${version.region} market trends`;

    const settled = await Promise.allSettled([
      this.search.search(competitorQuery, { maxResults: 4, searchDepth: 'basic' }),
      this.search.search(marketQuery, { maxResults: 4, searchDepth: 'basic' }),
    ]);

    const seenUrls = new Set<string>();
    const combined: EvidenceSource[] = [];

    for (const result of settled) {
      if (result.status === 'rejected') {
        logger.warn({ err: result.reason }, 'Live search query failed; continuing without those results');
        continue;
      }
      for (const item of result.value) {
        if (!seenUrls.has(item.url)) {
          seenUrls.add(item.url);
          combined.push(item);
        }
      }
    }

    return combined.slice(0, 8);
  }

  async validateIdeaVersion(
    version: IdeaVersionInput,
    options?: TriggerValidationInput,
    surveySignal?: SurveySignalSummary | null,
    smokeTestMetrics?: SmokeTestMetrics | null,
  ): Promise<{ report: ValidationReport; modelUsed: string }> {
    const evidenceSources = await this.gatherMarketEvidence(version);

    const { data, model } = await this.llm.generateJSON(
      {
        systemPrompt: SYSTEM_PROMPT,
        userPrompt: buildUserPrompt(
          version,
          options,
          evidenceSources,
          surveySignal,
          smokeTestMetrics,
        ),
        temperature: 0.25,
      },
      llmValidationOutputSchema,
    );

    // Map pillar results in canonical PILLAR_DEFINITIONS order
    const byKey = new Map(data.pillars.map((p) => [p.key, p]));

    const normalizedPillars = PILLAR_DEFINITIONS.map((def) => {
      const raw = byKey.get(def.key);
      if (!raw) {
        throw new Error(`Missing required pillar '${def.key}' in LLM response`);
      }
      const clampedScore = Math.max(0, Math.min(100, Math.round(raw.score)));
      return {
        key: def.key,
        label: def.label,
        weight: def.weight,
        score: clampedScore,
        tier: getVerdictTier(clampedScore),
        signal: raw.signal,
        observation: raw.observation,
        risks: raw.risks ?? [],
        recommendations: raw.recommendations ?? [],
      };
    });

    const compositeScore = computeCompositeScore(normalizedPillars);
    const verdictTier = getVerdictTier(compositeScore);
    const verdictLabel = data.verdictLabel?.trim() || getVerdictLabel(verdictTier);

    const report: ValidationReport = {
      compositeScore,
      verdictTier,
      verdictLabel,
      verdictSummary: data.verdictSummary,
      leadAnalystNote: data.leadAnalystNote,
      confidence: data.confidence ?? 'preliminary',
      confidenceNote: data.confidenceNote,
      ...(options?.focusPillars && options.focusPillars.length > 0
        ? { focusPillars: options.focusPillars as PillarKey[] }
        : {}),
      pillars: normalizedPillars,
      keyRisks: data.keyRisks,
      nextSteps: data.nextSteps,
      ...(evidenceSources.length > 0 ? { evidenceSources } : {}),
    };

    return { report, modelUsed: model };
  }
}
