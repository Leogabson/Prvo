import type { EvidenceSource } from '@prvo/shared';
import { env } from '../config/env.js';
import { logger } from '../logger.js';

export interface SearchOptions {
  maxResults?: number;
  searchDepth?: 'basic' | 'advanced';
}

export interface SearchService {
  readonly providerName: string;
  search(query: string, options?: SearchOptions): Promise<EvidenceSource[]>;
}

export class SearchServiceError extends Error {
  public readonly statusCode: number;
  public readonly provider: string;

  constructor(message: string, provider: string, statusCode = 502) {
    super(message);
    this.name = 'SearchServiceError';
    this.provider = provider;
    this.statusCode = statusCode;
  }
}

export interface TavilyConfig {
  apiKey: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

interface TavilyApiResult {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
}

interface TavilyApiResponse {
  results?: TavilyApiResult[];
  detail?: { error?: string };
  error?: string;
}

/**
 * Tavily Search REST API implementation of SearchService.
 */
export class TavilySearchProvider implements SearchService {
  public readonly providerName = 'tavily';
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: TavilyConfig) {
    if (!config.apiKey || config.apiKey.trim().length === 0) {
      throw new Error('TavilySearchProvider requires a non-empty apiKey');
    }
    this.apiKey = config.apiKey.trim();
    this.baseUrl = config.baseUrl || 'https://api.tavily.com';
    this.fetchFn = config.fetchFn || fetch;
  }

  async search(query: string, options: SearchOptions = {}): Promise<EvidenceSource[]> {
    const trimmedQuery = query.trim().slice(0, 300);
    if (!trimmedQuery) return [];

    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          query: trimmedQuery,
          search_depth: options.searchDepth ?? 'basic',
          max_results: options.maxResults ?? 5,
          include_answer: false,
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new SearchServiceError(`Tavily request failed: ${msg}`, this.providerName, 502);
    }

    let payload: TavilyApiResponse;
    try {
      payload = (await response.json()) as TavilyApiResponse;
    } catch {
      throw new SearchServiceError(
        `Tavily returned non-JSON response (HTTP ${response.status})`,
        this.providerName,
        502,
      );
    }

    if (!response.ok) {
      const errMsg =
        payload.detail?.error || payload.error || `HTTP ${response.status}`;
      throw new SearchServiceError(`Tavily API error: ${errMsg}`, this.providerName, 502);
    }

    const rawResults = payload.results ?? [];
    const normalized: EvidenceSource[] = [];

    for (const item of rawResults) {
      if (!item.url || !item.title || !item.content) continue;
      normalized.push({
        title: item.title.slice(0, 300),
        url: item.url,
        snippet: item.content.slice(0, 1000),
        query: trimmedQuery,
        ...(typeof item.score === 'number' ? { score: item.score } : {}),
      });
    }

    return normalized;
  }
}

/**
 * No-op / deterministic mock search provider when TAVILY_API_KEY is unset in dev/test.
 */
export class MockSearchProvider implements SearchService {
  public readonly providerName = 'mock-search';

  async search(): Promise<EvidenceSource[]> {
    return [];
  }
}

/**
 * Factory returning TavilySearchProvider when TAVILY_API_KEY is configured,
 * or MockSearchProvider in local development/test when unset.
 */
export function createSearchService(): SearchService {
  const tavilyKey = env.TAVILY_API_KEY?.trim();
  if (tavilyKey) {
    return new TavilySearchProvider({ apiKey: tavilyKey });
  }

  logger.warn(
    'TAVILY_API_KEY is not configured; using MockSearchProvider (no live web search).',
  );
  return new MockSearchProvider();
}
