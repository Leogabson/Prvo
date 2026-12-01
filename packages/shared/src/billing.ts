import { z } from 'zod';

export const USER_PLANS = ['free', 'pro'] as const;
export type UserPlan = (typeof USER_PLANS)[number];

export const PAYMENT_STATUSES = ['pending', 'success', 'failed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const FREE_ACTIVE_IDEAS_LIMIT = 3;
export const PRO_ACTIVE_IDEAS_LIMIT = 25;

export const checkoutRequestSchema = z.object({
  plan: z.enum(['pro']).default('pro'),
  callbackUrl: z.string().url().optional(),
});

export type CheckoutRequestInput = z.infer<typeof checkoutRequestSchema>;

export interface PaymentTransactionSummary {
  id: string;
  provider: string;
  reference: string;
  plan: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  paidAt: string | null;
  createdAt: string;
}

export interface BillingStatusResponse {
  plan: string;
  usage: {
    activeIdeas: number;
    limit: number;
  };
  proPlan: {
    name: string;
    activeIdeasLimit: number;
    amount: number;
    currency: string;
  };
  transactions: PaymentTransactionSummary[];
}

export interface CheckoutResponse {
  authorizationUrl: string;
  reference: string;
}
