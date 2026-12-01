import crypto from 'crypto';
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db/index.js';
import {
  users,
  refreshTokens,
  passwordResetTokens,
  paymentTransactions,
} from '../src/db/schema.js';
import {
  LivePaystackProvider,
  MockPaystackProvider,
  PaystackServiceError,
} from '../src/services/paystack.js';
import * as paystackModule from '../src/services/paystack.js';

describe('PaystackService Unit Tests', () => {
  it('LivePaystackProvider initializes and verifies transactions via REST API', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: true,
            data: {
              authorization_url: 'https://checkout.paystack.com/abc123',
              access_code: 'abc123',
              reference: 'prvo_ref_1',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: true,
            data: {
              status: 'success',
              amount: 1500000,
              currency: 'NGN',
              paid_at: '2026-11-30T12:00:00.000Z',
              authorization: { authorization_code: 'AUTH_xyz' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const provider = new LivePaystackProvider({
      secretKey: 'sk_test_123',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const init = await provider.initializeTransaction({
      email: 'founder@prvo.test',
      amount: 1500000,
      currency: 'NGN',
      reference: 'prvo_ref_1',
      callbackUrl: 'http://localhost:3001/billing/callback',
    });

    expect(init.authorizationUrl).toBe('https://checkout.paystack.com/abc123');

    const verified = await provider.verifyTransaction('prvo_ref_1');
    expect(verified.status).toBe('success');
    expect(verified.authorizationCode).toBe('AUTH_xyz');
  });

  it('LivePaystackProvider verifies HMAC-SHA512 webhook signatures accurately', () => {
    const secret = 'sk_test_webhook_secret';
    const provider = new LivePaystackProvider({ secretKey: secret });
    const rawBody = JSON.stringify({ event: 'charge.success', data: { reference: 'ref_1' } });
    const validSig = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');

    expect(provider.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(provider.verifyWebhookSignature(rawBody, 'invalid_signature')).toBe(false);
    expect(provider.verifyWebhookSignature(rawBody, undefined)).toBe(false);
  });

  it('LivePaystackProvider throws PaystackServiceError on API failure', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: false, message: 'Invalid key' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const provider = new LivePaystackProvider({
      secretKey: 'sk_test_bad',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(provider.verifyTransaction('ref_missing')).rejects.toThrow(
      PaystackServiceError,
    );
  });
});

describe('Billing API Integration Tests', () => {
  const app = createApp();
  let accessToken: string;

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(paystackModule, 'createPaystackService').mockReturnValue(
      new MockPaystackProvider('test_webhook_secret'),
    );

    await db.delete(paymentTransactions);
    await db.delete(refreshTokens);
    await db.delete(passwordResetTokens);
    await db.delete(users);

    const reg = await request(app).post('/auth/register').send({
      email: 'billing@prvo.test',
      password: 'StrongPassword123!',
      name: 'Billing Tester',
    });
    accessToken = reg.body.accessToken;
  });

  afterAll(async () => {
    await db.delete(paymentTransactions);
    await db.delete(refreshTokens);
    await db.delete(passwordResetTokens);
    await db.delete(users);
  });

  it('POST /billing/checkout + GET /billing/verify/:reference upgrades user to pro', async () => {
    const checkoutRes = await request(app)
      .post('/billing/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ plan: 'pro' });

    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.reference).toMatch(/^prvo_/);
    expect(checkoutRes.body.authorizationUrl).toContain(checkoutRes.body.reference);

    const verifyRes = await request(app)
      .get(`/billing/verify/${checkoutRes.body.reference}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.status).toBe('success');
    expect(verifyRes.body.plan).toBe('pro');

    const statusRes = await request(app)
      .get('/billing/status')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(statusRes.status).toBe(200);
    expect(statusRes.body.plan).toBe('pro');
    expect(statusRes.body.usage.limit).toBe(25);
    expect(statusRes.body.transactions).toHaveLength(1);
  });

  it('POST /billing/webhook rejects invalid signature with 401 and upgrades on valid charge.success', async () => {
    const checkoutRes = await request(app)
      .post('/billing/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ plan: 'pro' });

    const reference = checkoutRes.body.reference;
    const payload = JSON.stringify({
      event: 'charge.success',
      data: { reference, paid_at: new Date().toISOString() },
    });

    const badWebhook = await request(app)
      .post('/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', 'bad_sig')
      .send(payload);
    expect(badWebhook.status).toBe(401);

    const validSig = crypto
      .createHmac('sha512', 'test_webhook_secret')
      .update(payload)
      .digest('hex');

    const goodWebhook = await request(app)
      .post('/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', validSig)
      .send(payload);
    expect(goodWebhook.status).toBe(200);

    const statusRes = await request(app)
      .get('/billing/status')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(statusRes.body.plan).toBe('pro');
  });
});
