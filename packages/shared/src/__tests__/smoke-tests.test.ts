import { describe, it, expect } from 'vitest';
import {
  createSmokeTestSchema,
  submitSmokeLeadSchema,
  updateSmokeTestStatusSchema,
} from '../smoke-tests.js';

describe('Smoke Test Validation Schemas', () => {
  it('accepts empty createSmokeTestSchema for auto-generated defaults', () => {
    expect(createSmokeTestSchema.safeParse({}).success).toBe(true);
  });

  it('validates submitSmokeLeadSchema email requirement', () => {
    expect(
      submitSmokeLeadSchema.safeParse({
        email: 'buyer@company.com',
        name: 'Ada',
      }).success,
    ).toBe(true);

    expect(
      submitSmokeLeadSchema.safeParse({
        email: 'invalid-email',
      }).success,
    ).toBe(false);
  });

  it('validates updateSmokeTestStatusSchema', () => {
    expect(updateSmokeTestStatusSchema.safeParse({ status: 'paused' }).success).toBe(true);
    expect(updateSmokeTestStatusSchema.safeParse({ status: 'archived' }).success).toBe(false);
  });
});
