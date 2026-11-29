import { z } from 'zod';

export const PILLAR_KEYS = [
  'problem_severity',
  'market_size',
  'competition',
  'demand_signal',
  'feasibility',
  'business_model',
] as const;

export type PillarKey = (typeof PILLAR_KEYS)[number];

export const VERDICT_TIERS = ['brick', 'ochre', 'moss', 'verdigris'] as const;
export type VerdictTier = (typeof VERDICT_TIERS)[number];

export const CONFIDENCE_LEVELS = ['preliminary', 'low', 'medium', 'high'] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const VALIDATION_STATUSES = ['pending', 'running', 'completed', 'failed'] as const;
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number];

export interface PillarDefinition {
  key: PillarKey;
  order: string;
  label: string;
  weight: number;
  description: string;
  heaviest?: boolean;
}

/**
 * Single source of truth for Prvo's 6 evaluation dimensions (weights sum to 100%).
 */
export const PILLAR_DEFINITIONS: readonly PillarDefinition[] = [
  {
    key: 'problem_severity',
    order: '01',
    label: 'Problem severity',
    weight: 20,
    description: 'Depth of pain, urgency of workaround replacement',
  },
  {
    key: 'market_size',
    order: '02',
    label: 'Market size and growth',
    weight: 15,
    description: 'Addressable headroom & organic velocity',
  },
  {
    key: 'competition',
    order: '03',
    label: 'Competition and differentiation',
    weight: 15,
    description: 'Moat defensibility against incumbents and commoditized LLMs',
  },
  {
    key: 'demand_signal',
    order: '04',
    label: 'Demand signal',
    weight: 25,
    description: 'Observable commercial friction, LOIs, deposits, and unprompted inquiries',
    heaviest: true,
  },
  {
    key: 'feasibility',
    order: '05',
    label: 'Feasibility',
    weight: 10,
    description: 'Technical barrier, regulatory scrutiny, unit economic boundaries',
  },
  {
    key: 'business_model',
    order: '06',
    label: 'Business model viability',
    weight: 15,
    description: 'Willingness to pay, payback timeline, retention durability',
  },
] as const;

export const PILLAR_WEIGHTS: Record<PillarKey, number> = {
  problem_severity: 20,
  market_size: 15,
  competition: 15,
  demand_signal: 25,
  feasibility: 10,
  business_model: 15,
};

export function getVerdictTier(score: number): VerdictTier {
  if (score < 40) return 'brick';
  if (score < 60) return 'ochre';
  if (score < 80) return 'moss';
  return 'verdigris';
}

export function getVerdictLabel(tier: VerdictTier): string {
  switch (tier) {
    case 'brick':
      return 'Critical Risk';
    case 'ochre':
      return 'Uncertain Signal';
    case 'moss':
      return 'Promising Signal';
    case 'verdigris':
      return 'Strong Proof';
  }
}

export const pillarScoreSchema = z.object({
  key: z.enum(PILLAR_KEYS),
  label: z.string().min(1),
  weight: z.number().int().min(1).max(100),
  score: z.number().int().min(0).max(100),
  tier: z.enum(VERDICT_TIERS),
  signal: z.string().min(1).max(120),
  observation: z.string().min(1).max(1000),
  risks: z.array(z.string().min(1)).max(5),
  recommendations: z.array(z.string().min(1)).max(5),
});

export type PillarScore = z.infer<typeof pillarScoreSchema>;

export const evidenceSourceSchema = z.object({
  title: z.string().min(1).max(300),
  url: z.string().url(),
  snippet: z.string().min(1).max(1000),
  query: z.string().min(1).max(300),
  score: z.number().optional(),
});

export type EvidenceSource = z.infer<typeof evidenceSourceSchema>;

export const validationReportSchema = z.object({
  compositeScore: z.number().int().min(0).max(100),
  verdictTier: z.enum(VERDICT_TIERS),
  verdictLabel: z.string().min(1).max(80),
  verdictSummary: z.string().min(1).max(1500),
  leadAnalystNote: z.string().min(1).max(1000),
  confidence: z.enum(CONFIDENCE_LEVELS),
  confidenceNote: z.string().min(1).max(500),
  focusPillars: z.array(z.enum(PILLAR_KEYS)).optional(),
  pillars: z.array(pillarScoreSchema).length(6),
  keyRisks: z.array(z.string().min(1)).min(1).max(6),
  nextSteps: z.array(z.string().min(1)).min(1).max(6),
  evidenceSources: z.array(evidenceSourceSchema).max(15).optional(),
});

export type ValidationReport = z.infer<typeof validationReportSchema>;

export const triggerValidationSchema = z.object({
  focusPillars: z.array(z.enum(PILLAR_KEYS)).max(6).optional(),
  notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters').optional(),
});

export type TriggerValidationInput = z.infer<typeof triggerValidationSchema>;

/**
 * Computes the deterministic weighted composite score (0-100) from pillar scores.
 */
export function computeCompositeScore(
  pillars: ReadonlyArray<{ key: PillarKey; score: number }>,
): number {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const pillar of pillars) {
    const weight = PILLAR_WEIGHTS[pillar.key];
    const clampedScore = Math.max(0, Math.min(100, Math.round(pillar.score)));
    weightedSum += clampedScore * weight;
    totalWeight += weight;
  }

  if (totalWeight === 0) return 0;
  return Math.max(0, Math.min(100, Math.round(weightedSum / totalWeight)));
}

export interface IdeaValidationSummary {
  id: string;
  status: ValidationStatus;
  compositeScore: number | null;
  verdictTier: VerdictTier | null;
  verdictLabel: string | null;
  confidence: ConfidenceLevel | null;
  completedAt: string | null;
}

export interface IdeaValidation {
  id: string;
  ideaId: string;
  ideaVersionId: string;
  userId: string;
  status: ValidationStatus;
  modelUsed: string;
  compositeScore: number | null;
  verdictTier: VerdictTier | null;
  verdictLabel: string | null;
  confidence: ConfidenceLevel | null;
  report: ValidationReport | null;
  errorMessage: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
