import { describe, it, expect, vi } from 'vitest';
import {
  generateSurveySlug,
  buildDefaultSurveyQuestions,
  computeSurveySignalSummary,
} from '../src/services/surveys.js';
import { MockLLMProvider } from '../src/services/llm.js';
import { MockSearchProvider } from '../src/services/search.js';
import { ValidationService } from '../src/services/validation.js';

describe('Survey Service & Real Customer Signal Aggregation', () => {
  it('generateSurveySlug creates URL-safe slug with random suffix', () => {
    const slug = generateSurveySlug('CampusFix Infrastructure!');
    expect(slug).toMatch(/^campusfix-infrastructure-[0-9a-f]{4}$/);
  });

  it('buildDefaultSurveyQuestions creates 4 structured validation questions', () => {
    const questions = buildDefaultSurveyQuestions({
      title: 'CampusFix',
      problem: 'Students lack a reliable way to report broken dorm facilities.',
      targetCustomer: 'University housing operators',
      businessModelNote: '$500/campus/month',
    });

    expect(questions).toHaveLength(4);
    expect(questions.map((q) => q.id)).toEqual([
      'q_frequency',
      'q_severity',
      'q_wtp',
      'q_feedback',
    ]);
    expect(questions[2]!.prompt).toContain('$500/campus/month');
  });

  it('computeSurveySignalSummary aggregates pain rating, WTP rate, and LOI count', () => {
    const questions = buildDefaultSurveyQuestions({
      title: 'CampusFix',
      problem: 'Broken dorm facilities go unreported.',
      targetCustomer: 'Housing directors',
    });

    const summary = computeSurveySignalSummary(questions, [
      {
        answers: {
          q_frequency: 'Daily',
          q_severity: 5,
          q_wtp: 'Yes, I would pay now',
          q_feedback: 'Maintenance requests get lost in WhatsApp chats.',
        },
        loiOptIn: true,
      },
      {
        answers: {
          q_frequency: 'Weekly',
          q_severity: 3,
          q_wtp: 'Maybe, depending on pricing',
        },
        loiOptIn: false,
      },
    ]);

    expect(summary.responseCount).toBe(2);
    expect(summary.loiCount).toBe(1);
    expect(summary.avgPainRating).toBe(4);
    expect(summary.willingToPayRate).toBe(50);
    expect(summary.recentFeedback).toEqual([
      'Maintenance requests get lost in WhatsApp chats.',
    ]);
  });

  it('ValidationService injects real customer survey signal into LLM prompt', async () => {
    const mockLlm = new MockLLMProvider();
    const spy = vi.spyOn(mockLlm, 'generateJSON');
    const service = new ValidationService(mockLlm, new MockSearchProvider());

    await service.validateIdeaVersion(
      {
        title: 'CampusFix',
        problem: 'Broken dorm facilities go unreported.',
        targetCustomer: 'Housing directors',
        solution: 'Mobile reporting + SLA tracking.',
        businessModel: 'subscription',
        stage: 'researching',
        industry: 'proptech',
        region: 'West Africa',
        versionNumber: 1,
      },
      undefined,
      {
        responseCount: 12,
        loiCount: 4,
        avgPainRating: 4.5,
        willingToPayRate: 75,
        recentFeedback: ['Slow ticket turnaround'],
        questionBreakdowns: [],
      },
    );

    expect(spy).toHaveBeenCalledTimes(1);
    const promptArg = spy.mock.calls[0]![0].userPrompt;
    expect(promptArg).toContain('Real Customer Survey Signal (12 respondent(s)');
    expect(promptArg).toContain('Early-access / LOI opt-ins: 4');
    expect(promptArg).toContain('Immediate willingness to pay rate: 75%');
    expect(promptArg).toContain('Slow ticket turnaround');
  });
});
