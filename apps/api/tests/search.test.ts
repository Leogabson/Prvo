import { describe, it, expect, vi } from 'vitest';
import {
  TavilySearchProvider,
  SearchServiceError,
  type SearchService,
} from '../src/services/search.js';
import { MockLLMProvider } from '../src/services/llm.js';
import { ValidationService } from '../src/services/validation.js';

describe('TavilySearchProvider & Evidence Integration', () => {
  it('TavilySearchProvider calls /search with Bearer token and normalizes results', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              title: 'Cold Chain Telemetry Market Report',
              url: 'https://example.com/report',
              content: 'Cold chain monitoring market is growing at 14% CAGR.',
              score: 0.91,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new TavilySearchProvider({
      apiKey: 'tvly-test-key',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const results = await provider.search('cold chain telemetry market', {
      maxResults: 4,
      searchDepth: 'basic',
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      title: 'Cold Chain Telemetry Market Report',
      url: 'https://example.com/report',
      query: 'cold chain telemetry market',
      score: 0.91,
    });

    const [url, init] = mockFetch.mock.calls[0]!;
    expect(String(url)).toBe('https://api.tavily.com/search');
    expect((init as RequestInit).headers).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: 'Bearer tvly-test-key',
    });
  });

  it('TavilySearchProvider throws SearchServiceError on non-200 response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: { error: 'Invalid API key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const provider = new TavilySearchProvider({
      apiKey: 'tvly-bad-key',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(provider.search('test query')).rejects.toThrow(SearchServiceError);
  });

  it('ValidationService attaches deduplicated evidenceSources and degrades gracefully on search error', async () => {
    const mockSearch: SearchService = {
      providerName: 'mock-tavily',
      search: vi
        .fn()
        .mockResolvedValueOnce([
          {
            title: 'Competitor A Pricing',
            url: 'https://competitor-a.example.com',
            snippet: 'Starts at $299/mo per warehouse.',
            query: 'competitors',
          },
        ])
        .mockRejectedValueOnce(new Error('Transient timeout')),
    };

    const service = new ValidationService(new MockLLMProvider(), mockSearch);
    const { report } = await service.validateIdeaVersion({
      title: 'Cold-Chain Telemetry',
      problem: 'Manual temperature logs cause compliance fines.',
      targetCustomer: 'Mid-market cold storage operators',
      solution: 'Automated BLE sensor telemetry.',
      businessModel: 'subscription',
      stage: 'researching',
      industry: 'supply_chain',
      region: 'North America',
      versionNumber: 1,
    });

    expect(report.evidenceSources).toHaveLength(1);
    expect(report.evidenceSources![0]!.url).toBe('https://competitor-a.example.com');
  });
});
