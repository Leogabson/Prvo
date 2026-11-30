import { z } from 'zod';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_FAST,
  PILLAR_DEFINITIONS,
} from '@prvo/shared';
import { env } from '../config/env.js';
import { logger } from '../logger.js';

export interface LLMGenerateOptions {
  systemPrompt: string;
  userPrompt: string;
  model?: string;
  temperature?: number;
  responseMimeType?: 'application/json' | 'text/plain';
}

export interface LLMService {
  readonly providerName: string;
  readonly defaultModel: string;
  readonly fastModel: string;
  generateText(options: LLMGenerateOptions): Promise<{ text: string; model: string }>;
  generateJSON<T>(
    options: LLMGenerateOptions,
    schema: z.ZodType<T>,
  ): Promise<{ data: T; model: string }>;
}

export class LLMServiceError extends Error {
  public readonly statusCode: number;
  public readonly provider: string;

  constructor(message: string, provider: string, statusCode = 502) {
    super(message);
    this.name = 'LLMServiceError';
    this.provider = provider;
    this.statusCode = statusCode;
  }
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export interface GeminiProviderConfig {
  apiKey: string;
  defaultModel?: string;
  fastModel?: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

/**
 * Google Gemini implementation of LLMService using the official REST generateContent API.
 */
export class GeminiLLMProvider implements LLMService {
  public readonly providerName = 'gemini';
  public readonly defaultModel: string;
  public readonly fastModel: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: GeminiProviderConfig) {
    if (!config.apiKey || config.apiKey.trim().length === 0) {
      throw new Error('GeminiLLMProvider requires a non-empty apiKey');
    }
    this.apiKey = config.apiKey.trim();
    this.defaultModel = config.defaultModel || DEFAULT_GEMINI_MODEL;
    this.fastModel = config.fastModel || DEFAULT_GEMINI_MODEL_FAST;
    this.baseUrl = config.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
    this.fetchFn = config.fetchFn || fetch;
  }

  async generateText(options: LLMGenerateOptions): Promise<{ text: string; model: string }> {
    const requestedModel = options.model || this.defaultModel;
    try {
      return await this.callGenerateContent(requestedModel, options);
    } catch (err) {
      const isTransientDemandError =
        err instanceof LLMServiceError &&
        (err.message.includes('high demand') ||
          err.message.includes('503') ||
          err.message.includes('UNAVAILABLE'));

      if (isTransientDemandError && requestedModel !== this.fastModel) {
        logger.warn(
          { requestedModel, fallbackModel: this.fastModel },
          'Primary Gemini model experiencing high demand; retrying with fast model',
        );
        return await this.callGenerateContent(this.fastModel, options);
      }
      throw err;
    }
  }

  private async callGenerateContent(
    model: string,
    options: LLMGenerateOptions,
  ): Promise<{ text: string; model: string }> {
    const url = `${this.baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

    const body = {
      systemInstruction: {
        parts: [{ text: options.systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: options.userPrompt }],
        },
      ],
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        responseMimeType: options.responseMimeType ?? 'text/plain',
      },
    };

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new LLMServiceError(`Gemini request failed: ${msg}`, this.providerName, 502);
    }

    let payload: GeminiGenerateContentResponse;
    try {
      payload = (await response.json()) as GeminiGenerateContentResponse;
    } catch {
      throw new LLMServiceError(
        `Gemini returned non-JSON response (HTTP ${response.status})`,
        this.providerName,
        502,
      );
    }

    if (!response.ok) {
      const apiMsg = payload.error?.message || `HTTP ${response.status}`;
      throw new LLMServiceError(`Gemini API error: ${apiMsg}`, this.providerName, 502);
    }

    const parts = payload.candidates?.[0]?.content?.parts;
    const text = parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!text) {
      const reason = payload.candidates?.[0]?.finishReason || 'EMPTY_RESPONSE';
      throw new LLMServiceError(
        `Gemini returned empty content (${reason})`,
        this.providerName,
        502,
      );
    }

    return { text, model };
  }

  async generateJSON<T>(
    options: LLMGenerateOptions,
    schema: z.ZodType<T>,
  ): Promise<{ data: T; model: string }> {
    const { text, model } = await this.generateText({
      ...options,
      responseMimeType: 'application/json',
    });

    const cleaned = stripJsonCodeFences(text);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cleaned);
    } catch {
      throw new LLMServiceError(
        'Gemini returned invalid JSON payload',
        this.providerName,
        502,
      );
    }

    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      const issues = validated.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new LLMServiceError(
        `Gemini JSON failed schema validation: ${issues}`,
        this.providerName,
        502,
      );
    }

    return { data: validated.data, model };
  }
}

/**
 * Deterministic mock LLM provider used in development/test when GEMINI_API_KEY is unset.
 */
export class MockLLMProvider implements LLMService {
  public readonly providerName = 'mock-gemini';
  public readonly defaultModel: string;
  public readonly fastModel: string;

  constructor(defaultModel = DEFAULT_GEMINI_MODEL, fastModel = DEFAULT_GEMINI_MODEL_FAST) {
    this.defaultModel = defaultModel;
    this.fastModel = fastModel;
  }

  async generateText(options: LLMGenerateOptions): Promise<{ text: string; model: string }> {
    const model = options.model || this.defaultModel;
    return {
      text: `Mock synthesis completed for prompt (${options.userPrompt.slice(0, 60)}...)`,
      model,
    };
  }

  async generateJSON<T>(
    options: LLMGenerateOptions,
    schema: z.ZodType<T>,
  ): Promise<{ data: T; model: string }> {
    const model = options.model || this.defaultModel;
    const mockReport = {
      verdictLabel: 'Promising Signal',
      verdictSummary:
        'Preliminary AI synthesis indicates a coherent problem-solution fit with identifiable buyer urgency. Real customer interviews and willingness-to-pay tests are required before committing build resources.',
      leadAnalystNote:
        'Run 10 structured problem interviews with target buyers and test a landing page with explicit pricing before writing production code.',
      confidence: 'preliminary',
      confidenceNote:
        'Preliminary — based on AI structural & market synthesis only; no live customer signal recorded yet.',
      pillars: PILLAR_DEFINITIONS.map((def, idx) => {
        const scores = [74, 68, 62, 54, 78, 65];
        const score = scores[idx] ?? 65;
        return {
          key: def.key,
          score,
          signal: `${def.key.toUpperCase()} = ${(score / 100).toFixed(2)}`,
          observation: `Preliminary assessment of ${def.label.toLowerCase()} suggests moderate-to-promising structural viability.`,
          risks: [`Unverified real-world ${def.label.toLowerCase()} assumptions.`],
          recommendations: [`Gather primary customer evidence for ${def.label.toLowerCase()}.`],
        };
      }),
      keyRisks: [
        'Demand signal relies on structural assumptions rather than observed customer commitments.',
        'Incumbent workflows may create switching inertia unless ROI is immediate.',
        'Customer acquisition cost and payback period remain unmeasured.',
      ],
      nextSteps: [
        'Conduct 10–15 problem discovery interviews with target buyers.',
        'Test willingness to pay using a concrete pricing anchor or letter of intent.',
        'Map top 3 direct competitors and document switching friction.',
      ],
    };

    const validated = schema.parse(mockReport);
    return { data: validated, model };
  }
}

/**
 * Factory returning GeminiLLMProvider when GEMINI_API_KEY is configured,
 * or MockLLMProvider in local development/test when no key is provided.
 */
export function createLLMService(): LLMService {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    return new GeminiLLMProvider({
      apiKey,
      defaultModel: env.GEMINI_MODEL,
      fastModel: env.GEMINI_MODEL_FAST,
    });
  }

  logger.warn(
    'GEMINI_API_KEY is not configured; using MockLLMProvider for local/test execution.',
  );
  return new MockLLMProvider(env.GEMINI_MODEL, env.GEMINI_MODEL_FAST);
}
