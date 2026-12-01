import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { eq, and, desc, isNull } from 'drizzle-orm';
import {
  checkoutRequestSchema,
  PRO_ACTIVE_IDEAS_LIMIT,
} from '@prvo/shared';
import { db } from '../db/index.js';
import { users, paymentTransactions } from '../db/schema.js';
import { env } from '../config/env.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getUserUsage } from './me.js';
import { createPaystackService, PaystackServiceError } from '../services/paystack.js';
import { logger } from '../logger.js';

export const billingRouter = Router();

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

/**
 * GET /billing/status
 * Returns current plan, usage, Pro plan details, and payment transaction history.
 */
billingRouter.get('/status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;

  const found = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (found.length === 0) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found' });
    return;
  }

  const user = found[0]!;
  const usage = await getUserUsage(user.id, user.plan);

  const transactions = await db
    .select({
      id: paymentTransactions.id,
      provider: paymentTransactions.provider,
      reference: paymentTransactions.reference,
      plan: paymentTransactions.plan,
      amount: paymentTransactions.amount,
      currency: paymentTransactions.currency,
      status: paymentTransactions.status,
      paidAt: paymentTransactions.paidAt,
      createdAt: paymentTransactions.createdAt,
    })
    .from(paymentTransactions)
    .where(eq(paymentTransactions.userId, userId))
    .orderBy(desc(paymentTransactions.createdAt))
    .limit(20);

  res.status(200).json({
    plan: user.plan,
    usage,
    proPlan: {
      name: 'Pro',
      activeIdeasLimit: PRO_ACTIVE_IDEAS_LIMIT,
      amount: env.PAYSTACK_PRO_AMOUNT_KOBO,
      currency: env.PAYSTACK_CURRENCY,
    },
    transactions,
  });
});

/**
 * POST /billing/checkout
 * Initializes a Paystack transaction to upgrade to the Pro plan.
 */
billingRouter.post('/checkout', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.sub;

  const found = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (found.length === 0) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found' });
    return;
  }

  const user = found[0]!;
  if (user.plan === 'pro') {
    res.status(409).json({
      error: 'ALREADY_SUBSCRIBED',
      message: 'Your account is already on the Pro plan.',
    });
    return;
  }

  const parseResult = checkoutRequestSchema.safeParse(req.body ?? {});
  if (!parseResult.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid checkout request',
      issues: parseResult.error.issues,
    });
    return;
  }

  const reference = `prvo_${crypto.randomBytes(10).toString('hex')}`;
  const amount = env.PAYSTACK_PRO_AMOUNT_KOBO;
  const currency = env.PAYSTACK_CURRENCY;
  const callbackUrl = parseResult.data.callbackUrl || `${env.APP_URL}/billing/callback`;

  const paystack = createPaystackService();

  await db.insert(paymentTransactions).values({
    userId,
    provider: paystack.providerName,
    reference,
    plan: 'pro',
    amount,
    currency,
    status: 'pending',
  });

  try {
    const initialized = await paystack.initializeTransaction({
      email: user.email,
      amount,
      currency,
      reference,
      callbackUrl,
      planCode: env.PAYSTACK_PRO_PLAN_CODE,
      metadata: {
        userId,
        plan: 'pro',
      },
    });

    res.status(201).json({
      authorizationUrl: initialized.authorizationUrl,
      reference: initialized.reference,
    });
  } catch (err) {
    await db
      .update(paymentTransactions)
      .set({ status: 'failed', updatedAt: new Date() })
      .where(eq(paymentTransactions.reference, reference));

    const message = err instanceof Error ? err.message : 'Checkout initialization failed';
    const statusCode = err instanceof PaystackServiceError ? err.statusCode : 502;
    res.status(statusCode).json({ error: 'PAYSTACK_ERROR', message });
  }
});

/**
 * GET /billing/verify/:reference
 * Verifies a Paystack transaction and upgrades the user to Pro if paid.
 */
billingRouter.get(
  '/verify/:reference',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.sub;
    const reference = typeof req.params.reference === 'string' ? req.params.reference : '';
    if (!reference) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Reference is required' });
      return;
    }

    const txRows = await db
      .select()
      .from(paymentTransactions)
      .where(
        and(
          eq(paymentTransactions.reference, reference),
          eq(paymentTransactions.userId, userId),
        ),
      )
      .limit(1);

    if (txRows.length === 0) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Transaction not found' });
      return;
    }

    const tx = txRows[0]!;
    if (tx.status === 'success') {
      res.status(200).json({
        status: 'success',
        plan: 'pro',
        transaction: tx,
      });
      return;
    }

    const paystack = createPaystackService();
    try {
      const verification = await paystack.verifyTransaction(reference);

      const [updatedTx] = await db
        .update(paymentTransactions)
        .set({
          status: verification.status,
          paidAt: verification.paidAt,
          authorizationCode: verification.authorizationCode,
          updatedAt: new Date(),
        })
        .where(eq(paymentTransactions.id, tx.id))
        .returning();

      if (verification.status === 'success') {
        await db
          .update(users)
          .set({ plan: 'pro', updatedAt: new Date() })
          .where(eq(users.id, userId));
      }

      res.status(200).json({
        status: verification.status,
        plan: verification.status === 'success' ? 'pro' : 'free',
        transaction: updatedTx,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment verification failed';
      const statusCode = err instanceof PaystackServiceError ? err.statusCode : 502;
      res.status(statusCode).json({ error: 'PAYSTACK_ERROR', message });
    }
  },
);

/**
 * POST /billing/webhook
 * Paystack webhook handler verified via HMAC-SHA512 x-paystack-signature.
 */
billingRouter.post('/webhook', async (req: RawBodyRequest, res: Response) => {
  const signature =
    typeof req.headers['x-paystack-signature'] === 'string'
      ? req.headers['x-paystack-signature']
      : undefined;

  const paystack = createPaystackService();
  const rawBody = req.rawBody ?? JSON.stringify(req.body);

  if (!paystack.verifyWebhookSignature(rawBody, signature)) {
    logger.warn('Rejected Paystack webhook with invalid signature');
    res.status(401).json({ error: 'INVALID_SIGNATURE', message: 'Invalid webhook signature' });
    return;
  }

  const event = req.body as {
    event?: string;
    data?: {
      reference?: string;
      paid_at?: string;
      authorization?: { authorization_code?: string };
      metadata?: { userId?: string };
      customer?: { email?: string };
    };
  };

  if (event.event === 'charge.success' && event.data?.reference) {
    const reference = event.data.reference;
    const txRows = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.reference, reference))
      .limit(1);

    if (txRows.length > 0) {
      const tx = txRows[0]!;
      await db
        .update(paymentTransactions)
        .set({
          status: 'success',
          paidAt: event.data.paid_at ? new Date(event.data.paid_at) : new Date(),
          authorizationCode: event.data.authorization?.authorization_code ?? null,
          updatedAt: new Date(),
        })
        .where(eq(paymentTransactions.id, tx.id));

      await db
        .update(users)
        .set({ plan: 'pro', updatedAt: new Date() })
        .where(eq(users.id, tx.userId));
    }
  } else if (event.event === 'subscription.disable' && event.data?.customer?.email) {
    await db
      .update(users)
      .set({ plan: 'free', updatedAt: new Date() })
      .where(eq(users.email, event.data.customer.email));
  }

  res.status(200).json({ received: true });
});
