import crypto from 'crypto';
import { env } from '../config/env.js';
import { logger } from '../logger.js';

export interface InitializeCheckoutInput {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  planCode?: string | undefined;
  metadata?: Record<string, unknown>;
}

export interface InitializeCheckoutResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export interface VerifyTransactionResult {
  status: 'success' | 'failed' | 'pending';
  amount: number;
  currency: string;
  paidAt: Date | null;
  authorizationCode: string | null;
}

export interface PaystackService {
  readonly providerName: string;
  initializeTransaction(input: InitializeCheckoutInput): Promise<InitializeCheckoutResult>;
  verifyTransaction(reference: string): Promise<VerifyTransactionResult>;
  verifyWebhookSignature(rawBody: Buffer | string | undefined, signature: string | undefined): boolean;
}

export class PaystackServiceError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'PaystackServiceError';
    this.statusCode = statusCode;
  }
}

export interface PaystackConfig {
  secretKey: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

interface PaystackApiResponse<T> {
  status?: boolean;
  message?: string;
  data?: T;
}

/**
 * Live Paystack REST API provider.
 */
export class LivePaystackProvider implements PaystackService {
  public readonly providerName = 'paystack';
  private readonly secretKey: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: PaystackConfig) {
    if (!config.secretKey || config.secretKey.trim().length === 0) {
      throw new Error('LivePaystackProvider requires a non-empty secretKey');
    }
    this.secretKey = config.secretKey.trim();
    this.baseUrl = config.baseUrl || 'https://api.paystack.co';
    this.fetchFn = config.fetchFn || fetch;
  }

  async initializeTransaction(
    input: InitializeCheckoutInput,
  ): Promise<InitializeCheckoutResult> {
    const body: Record<string, unknown> = {
      email: input.email,
      amount: input.amount,
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      ...(input.planCode ? { plan: input.planCode } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    };

    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/transaction/initialize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.secretKey}`,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new PaystackServiceError(`Paystack initialize failed: ${msg}`, 502);
    }

    const payload = (await response.json()) as PaystackApiResponse<{
      authorization_url: string;
      access_code: string;
      reference: string;
    }>;

    if (!response.ok || !payload.status || !payload.data?.authorization_url) {
      throw new PaystackServiceError(
        `Paystack API error: ${payload.message || `HTTP ${response.status}`}`,
        502,
      );
    }

    return {
      authorizationUrl: payload.data.authorization_url,
      accessCode: payload.data.access_code,
      reference: payload.data.reference,
    };
  }

  async verifyTransaction(reference: string): Promise<VerifyTransactionResult> {
    let response: Response;
    try {
      response = await this.fetchFn(
        `${this.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
          },
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new PaystackServiceError(`Paystack verify failed: ${msg}`, 502);
    }

    const payload = (await response.json()) as PaystackApiResponse<{
      status: string;
      amount: number;
      currency: string;
      paid_at?: string | null;
      authorization?: { authorization_code?: string };
    }>;

    if (!response.ok || !payload.status || !payload.data) {
      throw new PaystackServiceError(
        `Paystack verify error: ${payload.message || `HTTP ${response.status}`}`,
        502,
      );
    }

    const rawStatus = payload.data.status;
    const status: 'success' | 'failed' | 'pending' =
      rawStatus === 'success'
        ? 'success'
        : rawStatus === 'failed' || rawStatus === 'abandoned'
        ? 'failed'
        : 'pending';

    return {
      status,
      amount: payload.data.amount,
      currency: payload.data.currency,
      paidAt: payload.data.paid_at ? new Date(payload.data.paid_at) : null,
      authorizationCode: payload.data.authorization?.authorization_code ?? null,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer | string | undefined,
    signature: string | undefined,
  ): boolean {
    if (!rawBody || !signature) return false;
    const expected = crypto
      .createHmac('sha512', this.secretKey)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature.trim(), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }
}

/**
 * Deterministic mock Paystack provider used in dev/test when PAYSTACK_SECRET_KEY is unset.
 */
export class MockPaystackProvider implements PaystackService {
  public readonly providerName = 'mock-paystack';
  private readonly webhookSecret: string;

  constructor(webhookSecret = 'mock_paystack_secret') {
    this.webhookSecret = webhookSecret;
  }

  async initializeTransaction(
    input: InitializeCheckoutInput,
  ): Promise<InitializeCheckoutResult> {
    const separator = input.callbackUrl.includes('?') ? '&' : '?';
    return {
      authorizationUrl: `${input.callbackUrl}${separator}reference=${encodeURIComponent(input.reference)}&mock=1`,
      accessCode: `mock_access_${input.reference}`,
      reference: input.reference,
    };
  }

  async verifyTransaction(): Promise<VerifyTransactionResult> {
    return {
      status: 'success',
      amount: env.PAYSTACK_PRO_AMOUNT_KOBO,
      currency: env.PAYSTACK_CURRENCY,
      paidAt: new Date(),
      authorizationCode: 'AUTH_mock_prvo',
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer | string | undefined,
    signature: string | undefined,
  ): boolean {
    if (!rawBody || !signature) return false;
    const expected = crypto
      .createHmac('sha512', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    const sigBuf = Buffer.from(signature.trim(), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }
}

export function createPaystackService(): PaystackService {
  const key = env.PAYSTACK_SECRET_KEY?.trim();
  if (key) {
    return new LivePaystackProvider({ secretKey: key });
  }

  logger.warn(
    'PAYSTACK_SECRET_KEY is not configured; using MockPaystackProvider for local/test checkout.',
  );
  return new MockPaystackProvider();
}
