import { describe, it, expect } from 'vitest';
import {
  createSurveySchema,
  submitSurveyResponseSchema,
  updateSurveyStatusSchema,
} from '../surveys.js';

describe('Survey Validation Schemas', () => {
  it('accepts empty createSurveySchema for auto-generated survey defaults', () => {
    expect(createSurveySchema.safeParse({}).success).toBe(true);
  });

  it('validates custom survey questions', () => {
    const res = createSurveySchema.safeParse({
      title: 'Cold-Chain Pain Check',
      questions: [
        {
          id: 'q1',
          prompt: 'How often do you audit temperature logs?',
          type: 'single_choice',
          required: true,
          options: ['Daily', 'Weekly', 'Monthly'],
        },
      ],
    });
    expect(res.success).toBe(true);
  });

  it('validates submitSurveyResponseSchema with answers and optional email', () => {
    expect(
      submitSurveyResponseSchema.safeParse({
        answers: { q_frequency: 'Daily', q_severity: 5 },
        respondentEmail: '',
        loiOptIn: false,
      }).success,
    ).toBe(true);

    expect(
      submitSurveyResponseSchema.safeParse({
        answers: { q_frequency: 'Daily' },
        respondentEmail: 'not-an-email',
      }).success,
    ).toBe(false);
  });

  it('validates updateSurveyStatusSchema', () => {
    expect(updateSurveyStatusSchema.safeParse({ status: 'closed' }).success).toBe(true);
    expect(updateSurveyStatusSchema.safeParse({ status: 'invalid' }).success).toBe(false);
  });
});
