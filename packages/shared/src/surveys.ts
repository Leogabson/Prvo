import { z } from 'zod';

export const SURVEY_STATUSES = ['active', 'closed'] as const;
export type SurveyStatus = (typeof SURVEY_STATUSES)[number];

export const SURVEY_QUESTION_TYPES = [
  'single_choice',
  'rating_1_5',
  'text',
  'yes_no',
] as const;
export type SurveyQuestionType = (typeof SURVEY_QUESTION_TYPES)[number];

export const surveyQuestionSchema = z.object({
  id: z.string().min(1).max(64),
  prompt: z.string().trim().min(3).max(300),
  type: z.enum(SURVEY_QUESTION_TYPES),
  required: z.boolean().default(true),
  options: z.array(z.string().trim().min(1).max(120)).max(8).optional(),
});

export type SurveyQuestion = z.infer<typeof surveyQuestionSchema>;

export const createSurveySchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  questions: z.array(surveyQuestionSchema).min(1).max(8).optional(),
});

export type CreateSurveyInput = z.infer<typeof createSurveySchema>;

export const updateSurveyStatusSchema = z.object({
  status: z.enum(SURVEY_STATUSES),
});

export const updateSurveyCopySchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  questions: z.array(surveyQuestionSchema).min(1).max(8),
});

export type UpdateSurveyCopyInput = z.infer<typeof updateSurveyCopySchema>;

export const submitSurveyResponseSchema = z.object({
  answers: z.record(z.string(), z.union([z.string().max(1000), z.number().min(1).max(5)])),
  respondentEmail: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .optional()
    .or(z.literal(''))
    .nullable(),
  loiOptIn: z.boolean().optional().default(false),
});

export type SubmitSurveyResponseInput = z.infer<typeof submitSurveyResponseSchema>;

export interface SurveySignalSummary {
  responseCount: number;
  loiCount: number;
  avgPainRating: number | null;
  willingToPayRate: number | null;
  recentFeedback?: string[];
  questionBreakdowns: Array<{
    questionId: string;
    prompt: string;
    totalAnswers: number;
    counts: Record<string, number>;
  }>;
}

export interface SurveyLead {
  id: string;
  email: string;
  loiOptIn: boolean;
  createdAt: string;
}

export interface Survey {
  id: string;
  ideaId: string;
  userId: string;
  slug: string;
  title: string;
  description: string | null;
  status: SurveyStatus;
  questions: SurveyQuestion[];
  signalSummary?: SurveySignalSummary;
  leads?: SurveyLead[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicSurvey {
  slug: string;
  title: string;
  description: string | null;
  status: SurveyStatus;
  questions: SurveyQuestion[];
}
