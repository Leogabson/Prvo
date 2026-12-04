import { z } from 'zod';

export const SMOKE_TEST_STATUSES = ['active', 'paused'] as const;
export type SmokeTestStatus = (typeof SMOKE_TEST_STATUSES)[number];

export const smokeTestValuePropSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(300),
});

export const smokeTestContentSchema = z.object({
  headline: z.string().trim().min(3).max(140),
  subheadline: z.string().trim().min(10).max(400),
  valueProps: z.array(smokeTestValuePropSchema).min(1).max(4),
  ctaLabel: z.string().trim().min(2).max(50),
  priceAnchor: z.string().trim().max(120).optional().nullable(),
});

export type SmokeTestContent = z.infer<typeof smokeTestContentSchema>;

export const createSmokeTestSchema = z.object({
  headline: z.string().trim().min(3).max(140).optional(),
  subheadline: z.string().trim().min(10).max(400).optional(),
  ctaLabel: z.string().trim().min(2).max(50).optional(),
  priceAnchor: z.string().trim().max(120).optional().nullable(),
});

export type CreateSmokeTestInput = z.infer<typeof createSmokeTestSchema>;

export const updateSmokeTestStatusSchema = z.object({
  status: z.enum(SMOKE_TEST_STATUSES),
});

export const updateSmokeTestContentSchema = smokeTestContentSchema;
export type UpdateSmokeTestContentInput = z.infer<typeof updateSmokeTestContentSchema>;

export const submitSmokeLeadSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  name: z.string().trim().max(100).optional().or(z.literal('')).nullable(),
  note: z.string().trim().max(300).optional().or(z.literal('')).nullable(),
});

export type SubmitSmokeLeadInput = z.infer<typeof submitSmokeLeadSchema>;

export interface SmokeTestMetrics {
  views: number;
  ctaClicks: number;
  leadsCount: number;
  conversionRate: number | null;
}

export interface SmokeTestLead {
  id: string;
  email: string;
  name: string | null;
  note: string | null;
  createdAt: string;
}

export interface SmokeTest {
  id: string;
  ideaId: string;
  userId: string;
  slug: string;
  status: SmokeTestStatus;
  content: SmokeTestContent;
  metrics: SmokeTestMetrics;
  leads?: SmokeTestLead[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicSmokeTest {
  slug: string;
  status: SmokeTestStatus;
  content: SmokeTestContent;
}
