import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import {
  GeminiLLMProvider,
  MockLLMProvider,
  LLMServiceError,
} from '../src/services/llm.js';
import { ValidationService } from '../src/services/validation.js';
import { MockSearchProvider } from '../src/services/search.js';
import { PILLAR_KEYS } from '@prvo/shared';

describe('GeminiLLMProvider & ValidationService', () => {
  const sampleVersion = {
    title: 'Cold-Chain Telemetry Compliance',
    problem: 'Warehouses incur regulatory fines from manual paper temperature logs.',
    targetCustomer: 'Mid-market cold storage operators in North America',
    solution: 'Automated wireless sensor telemetry with audit-ready compliance ledgers.',
    businessModel: 'subscription',
    businessModelNote: '$450/facility/month',
    stage: 'researching',
    industry: 'supply_chain',
    region: 'North America',
    versionNumber: 1,
  };

  it('GeminiLLMProvider calls generateContent with x-goog-api-key and parses JSON', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '```json\n{"score": 85, "summary": "Strong"}\n```' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiLLMProvider({
      apiKey: 'test-gemini-key',
      defaultModel: 'gemini-3.5-flash',
      fastModel: 'gemini-3.1-flash-lite',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const schema = z.object({ score: z.number(), summary: z.string() });
    const result = await provider.generateJSON(
      {
        systemPrompt: 'System',
        userPrompt: 'User',
      },
      schema,
    );

    expect(result.model).toBe('gemini-3.5-flash');
    expect(result.data).toEqual({ score: 85, summary: 'Strong' });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0]!;
    expect(String(url)).toContain('/models/gemini-3.5-flash:generateContent');
    expect((init as RequestInit).headers).toMatchObject({
      'Content-Type': 'application/json',
      'x-goog-api-key': 'test-gemini-key',
    });
  });

  it('GeminiLLMProvider throws LLMServiceError on non-200 API response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 429, message: 'Quota exceeded' },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiLLMProvider({
      apiKey: 'test-gemini-key',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(
      provider.generateText({ systemPrompt: 'Sys', userPrompt: 'Usr' }),
    ).rejects.toThrow(LLMServiceError);
  });

  it('ValidationService normalizes 6 pillars and computes deterministic compositeScore', async () => {
    const mockProvider = new MockLLMProvider('gemini-3.5-flash', 'gemini-3.1-flash-lite');
    const service = new ValidationService(mockProvider, new MockSearchProvider());

    const { report, modelUsed } = await service.validateIdeaVersion(sampleVersion, {
      focusPillars: ['demand_signal', 'competition'],
      notes: 'Evaluating cold-chain compliance wedge.',
    });

    expect(modelUsed).toBe('gemini-3.5-flash');
    expect(report.pillars).toHaveLength(6);
    expect(report.pillars.map((p) => p.key)).toEqual([...PILLAR_KEYS]);
    expect(report.focusPillars).toEqual(['demand_signal', 'competition']);
    expect(report.confidence).toBe('preliminary');
    // Mock scores: 74*0.2 + 68*0.15 + 62*0.15 + 54*0.25 + 78*0.1 + 65*0.15
    // = 14.8 + 10.2 + 9.3 + 13.5 + 7.8 + 9.75 = 65.35 -> 65
    expect(report.compositeScore).toBe(65);
    expect(report.verdictTier).toBe('moss');
  });
});
