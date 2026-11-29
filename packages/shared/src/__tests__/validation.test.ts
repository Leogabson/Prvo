import { describe, it, expect } from 'vitest';
import {
  PILLAR_DEFINITIONS,
  PILLAR_WEIGHTS,
  computeCompositeScore,
  getVerdictTier,
  getVerdictLabel,
  triggerValidationSchema,
} from '../validation.js';

describe('Validation Domain & Scoring Helpers', () => {
  it('defines 6 pillars whose weights sum to exactly 100', () => {
    expect(PILLAR_DEFINITIONS).toHaveLength(6);
    const totalWeight = PILLAR_DEFINITIONS.reduce((acc, p) => acc + p.weight, 0);
    expect(totalWeight).toBe(100);

    const mapWeight = Object.values(PILLAR_WEIGHTS).reduce((acc, w) => acc + w, 0);
    expect(mapWeight).toBe(100);
  });

  it('computes weighted composite score deterministically', () => {
    const score = computeCompositeScore([
      { key: 'problem_severity', score: 80 }, // 80 * 20 = 1600
      { key: 'market_size', score: 70 }, // 70 * 15 = 1050
      { key: 'competition', score: 60 }, // 60 * 15 = 900
      { key: 'demand_signal', score: 40 }, // 40 * 25 = 1000
      { key: 'feasibility', score: 90 }, // 90 * 10 = 900
      { key: 'business_model', score: 50 }, // 50 * 15 = 750
    ]);
    // Sum = 6200 / 100 = 62
    expect(score).toBe(62);
  });

  it('clamps out-of-range pillar scores when computing composite', () => {
    const score = computeCompositeScore([
      { key: 'problem_severity', score: 150 },
      { key: 'market_size', score: -20 },
      { key: 'competition', score: 50 },
      { key: 'demand_signal', score: 50 },
      { key: 'feasibility', score: 50 },
      { key: 'business_model', score: 50 },
    ]);
    // (100*20 + 0*15 + 50*15 + 50*25 + 50*10 + 50*15) / 100 = (2000 + 750 + 1250 + 500 + 750)/100 = 52.5 -> 53
    expect(score).toBe(53);
  });

  it('maps scores to the 4 verdict tiers and labels accurately', () => {
    expect(getVerdictTier(0)).toBe('brick');
    expect(getVerdictTier(39)).toBe('brick');
    expect(getVerdictLabel('brick')).toBe('Critical Risk');

    expect(getVerdictTier(40)).toBe('ochre');
    expect(getVerdictTier(59)).toBe('ochre');
    expect(getVerdictLabel('ochre')).toBe('Uncertain Signal');

    expect(getVerdictTier(60)).toBe('moss');
    expect(getVerdictTier(79)).toBe('moss');
    expect(getVerdictLabel('moss')).toBe('Promising Signal');

    expect(getVerdictTier(80)).toBe('verdigris');
    expect(getVerdictTier(100)).toBe('verdigris');
    expect(getVerdictLabel('verdigris')).toBe('Strong Proof');
  });

  it('validates triggerValidationSchema with optional focusPillars and notes', () => {
    expect(triggerValidationSchema.safeParse({}).success).toBe(true);
    expect(
      triggerValidationSchema.safeParse({
        focusPillars: ['demand_signal', 'competition'],
        notes: 'Focus on enterprise procurement cycle.',
      }).success,
    ).toBe(true);
    expect(
      triggerValidationSchema.safeParse({
        focusPillars: ['invalid_pillar'],
      }).success,
    ).toBe(false);
  });
});
