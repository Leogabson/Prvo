import { describe, it, expect, vi } from 'vitest';
import {
  generateSmokeTestSlug,
  buildDefaultSmokeTestContent,
  computeSmokeTestMetrics,
} from '../src/services/smoke-tests.js';
import { MockLLMProvider } from '../src/services/llm.js';
import { MockSearchProvider } from '../src/services/search.js';
import { ValidationService } from '../src/services/validation.js';

describe('Smoke Test Service & Conversion Signal', () => {
  it('generateSmokeTestSlug creates URL-safe slug with suffix', () => {
    expect(generateSmokeTestSlug('Float Cashflow!')).toMatch(/^float-cashflow-[0-9a-f]{4}$/);
  });

  it('buildDefaultSmokeTestContent generates headline, subheadline, 3 valueProps, and CTA', () => {
    const content = buildDefaultSmokeTestContent({
      title: 'Float',
      problem: 'SMEs lack cashflow visibility.',
      targetCustomer: 'Small retail businesses',
      solution: 'Automated cashflow forecasting and alerts.',
      businessModelNote: '₦5,000/month',
    });

    expect(content.headline).toBe('Float');
    expect(content.valueProps).toHaveLength(3);
    expect(content.ctaLabel).toBe('Request Early Access');
    expect(content.priceAnchor).toBe('₦5,000/month');
  });

  it('computeSmokeTestMetrics calculates conversionRate to 1 decimal place', () => {
    expect(computeSmokeTestMetrics(80, 20, 10)).toEqual({
      views: 80,
      ctaClicks: 20,
      leadsCount: 10,
      conversionRate: 12.5,
    });
    expect(computeSmokeTestMetrics(0, 0, 0).conversionRate).toBeNull();
  });

  it('ValidationService injects landing-page smoke-test conversion metrics into LLM prompt', async () => {
    const mockLlm = new MockLLMProvider();
    const spy = vi.spyOn(mockLlm, 'generateJSON');
    const service = new ValidationService(mockLlm, new MockSearchProvider());

    await service.validateIdeaVersion(
      {
        title: 'Float',
        problem: 'SMEs lack cashflow visibility.',
        targetCustomer: 'Small retail businesses',
        solution: 'Automated cashflow forecasting.',
        businessModel: 'subscription',
        stage: 'researching',
        industry: 'fintech',
        region: 'Nigeria',
        versionNumber: 1,
      },
      undefined,
      null,
      { views: 100, ctaClicks: 30, leadsCount: 14, conversionRate: 14 },
    );

    const promptArg = spy.mock.calls[0]![0].userPrompt;
    expect(promptArg).toContain('Landing-Page Smoke Test Traction');
    expect(promptArg).toContain('Waitlist / Pilot leads: 14');
    expect(promptArg).toContain('Visitor-to-lead conversion rate: 14%');
  });
});
