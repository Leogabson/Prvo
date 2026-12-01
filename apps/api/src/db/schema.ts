import {
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
  integer,
  boolean,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import type { ValidationReport, SurveyQuestion, SmokeTestContent } from '@prvo/shared';

/**
 * Smoke-test table verifying database connection and migration execution.
 */
export const migrationsCheck = pgTable('_migrations_check', {
  id: serial('id').primaryKey(),
  migrationName: text('migration_name').notNull(),
  appliedAt: timestamp('applied_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Users table
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    name: text('name'),
    avatarUrl: text('avatar_url'),
    googleId: text('google_id').unique(),
    role: text('role', { enum: ['user', 'admin'] }).default('user').notNull(),
    plan: text('plan').default('free').notNull(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_idx').on(table.email),
    uniqueIndex('users_google_id_idx').on(table.googleId),
  ]
);

/**
 * Refresh tokens table with token families and rotation tracking
 */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    replacedById: uuid('replaced_by_id'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('refresh_tokens_user_id_idx').on(table.userId),
    index('refresh_tokens_family_id_idx').on(table.familyId),
    index('refresh_tokens_token_hash_idx').on(table.tokenHash),
  ]
);

/**
 * Password reset tokens table
 */
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('password_reset_tokens_user_id_idx').on(table.userId),
    index('password_reset_tokens_token_hash_idx').on(table.tokenHash),
  ]
);

/**
 * Plan limits table
 */
export const planLimits = pgTable(
  'plan_limits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    plan: text('plan').notNull(),
    key: text('key').notNull(),
    value: integer('value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('plan_limits_plan_key_idx').on(table.plan, table.key),
  ]
);

/**
 * Ideas table
 */
export const ideas = pgTable(
  'ideas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    status: text('status', { enum: ['draft', 'active', 'archived'] })
      .default('draft')
      .notNull(),
    currentVersionId: uuid('current_version_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ideas_user_id_idx').on(table.userId),
    index('ideas_status_idx').on(table.status),
    index('ideas_current_version_idx').on(table.currentVersionId),
  ]
);

/**
 * Idea versions table preserving historical iterations
 */
export const ideaVersions = pgTable(
  'idea_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ideaId: uuid('idea_id')
      .notNull()
      .references(() => ideas.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    title: text('title').notNull(),
    problem: text('problem').notNull(),
    targetCustomer: text('target_customer').notNull(),
    solution: text('solution').notNull(),
    businessModel: text('business_model', {
      enum: [
        'subscription',
        'marketplace',
        'advertising',
        'one_time_sale',
        'freemium',
        'services',
        'other',
      ],
    }).notNull(),
    businessModelNote: text('business_model_note'),
    stage: text('stage', {
      enum: ['idea_only', 'researching', 'prototype', 'launched'],
    }).notNull(),
    industry: text('industry', {
      enum: [
        'b2b_saas',
        'consumer_tech',
        'fintech',
        'healthtech',
        'edtech',
        'ecommerce',
        'ai_ml',
        'cleantech',
        'proptech',
        'creator_economy',
        'developer_tools',
        'supply_chain',
        'hardware',
        'media_entertainment',
        'other',
      ],
    }).notNull(),
    industryOther: text('industry_other'),
    region: text('region').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idea_versions_idea_id_idx').on(table.ideaId),
    uniqueIndex('idea_versions_idea_version_idx').on(table.ideaId, table.versionNumber),
  ]
);

/**
 * Idea validations table storing AI-assisted & empirical validation verdicts
 */
export const ideaValidations = pgTable(
  'idea_validations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ideaId: uuid('idea_id')
      .notNull()
      .references(() => ideas.id, { onDelete: 'cascade' }),
    ideaVersionId: uuid('idea_version_id')
      .notNull()
      .references(() => ideaVersions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status', {
      enum: ['pending', 'running', 'completed', 'failed'],
    })
      .default('pending')
      .notNull(),
    modelUsed: text('model_used').notNull(),
    compositeScore: integer('composite_score'),
    verdictTier: text('verdict_tier', {
      enum: ['brick', 'ochre', 'moss', 'verdigris'],
    }),
    verdictLabel: text('verdict_label'),
    confidence: text('confidence', {
      enum: ['preliminary', 'low', 'medium', 'high'],
    }),
    report: jsonb('report').$type<ValidationReport | null>(),
    errorMessage: text('error_message'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idea_validations_idea_id_idx').on(table.ideaId),
    index('idea_validations_version_id_idx').on(table.ideaVersionId),
    index('idea_validations_user_id_idx').on(table.userId),
    index('idea_validations_status_idx').on(table.status),
  ]
);

/**
 * Public validation surveys for collecting real customer signal
 */
export const surveys = pgTable(
  'surveys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ideaId: uuid('idea_id')
      .notNull()
      .references(() => ideas.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: ['active', 'closed'] })
      .default('active')
      .notNull(),
    questions: jsonb('questions').$type<SurveyQuestion[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('surveys_idea_id_idx').on(table.ideaId),
    index('surveys_user_id_idx').on(table.userId),
    uniqueIndex('surveys_slug_idx').on(table.slug),
  ]
);

/**
 * Individual respondent submissions for public surveys
 */
export const surveyResponses = pgTable(
  'survey_responses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    surveyId: uuid('survey_id')
      .notNull()
      .references(() => surveys.id, { onDelete: 'cascade' }),
    answers: jsonb('answers').$type<Record<string, string | number>>().notNull(),
    respondentEmail: text('respondent_email'),
    loiOptIn: boolean('loi_opt_in').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('survey_responses_survey_id_idx').on(table.surveyId),
  ]
);

/**
 * Payment transactions table tracking Paystack checkouts and plan upgrades
 */
export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').default('paystack').notNull(),
    reference: text('reference').notNull().unique(),
    plan: text('plan').notNull(),
    amount: integer('amount').notNull(),
    currency: text('currency').default('NGN').notNull(),
    status: text('status', { enum: ['pending', 'success', 'failed'] })
      .default('pending')
      .notNull(),
    authorizationCode: text('authorization_code'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payment_transactions_user_id_idx').on(table.userId),
    uniqueIndex('payment_transactions_reference_idx').on(table.reference),
  ]
);

/**
 * Landing-page smoke tests for measuring real visitor-to-lead conversion
 */
export const smokeTests = pgTable(
  'smoke_tests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ideaId: uuid('idea_id')
      .notNull()
      .references(() => ideas.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    status: text('status', { enum: ['active', 'paused'] })
      .default('active')
      .notNull(),
    content: jsonb('content').$type<SmokeTestContent>().notNull(),
    views: integer('views').default(0).notNull(),
    ctaClicks: integer('cta_clicks').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('smoke_tests_idea_id_idx').on(table.ideaId),
    index('smoke_tests_user_id_idx').on(table.userId),
    uniqueIndex('smoke_tests_slug_idx').on(table.slug),
  ]
);

/**
 * Waitlist / pilot leads captured by landing-page smoke tests
 */
export const smokeTestLeads = pgTable(
  'smoke_test_leads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    smokeTestId: uuid('smoke_test_id')
      .notNull()
      .references(() => smokeTests.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    name: text('name'),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('smoke_test_leads_smoke_test_id_idx').on(table.smokeTestId),
  ]
);

// Drizzle relations
export const usersRelations = relations(users, ({ many }) => ({
  refreshTokens: many(refreshTokens),
  passwordResetTokens: many(passwordResetTokens),
  ideas: many(ideas),
  validations: many(ideaValidations),
  paymentTransactions: many(paymentTransactions),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, {
    fields: [refreshTokens.userId],
    references: [users.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, {
    fields: [passwordResetTokens.userId],
    references: [users.id],
  }),
}));

export const ideasRelations = relations(ideas, ({ one, many }) => ({
  user: one(users, {
    fields: [ideas.userId],
    references: [users.id],
  }),
  currentVersion: one(ideaVersions, {
    fields: [ideas.currentVersionId],
    references: [ideaVersions.id],
  }),
  versions: many(ideaVersions),
  validations: many(ideaValidations),
  surveys: many(surveys),
}));

export const ideaVersionsRelations = relations(ideaVersions, ({ one, many }) => ({
  idea: one(ideas, {
    fields: [ideaVersions.ideaId],
    references: [ideas.id],
  }),
  validations: many(ideaValidations),
}));

export const ideaValidationsRelations = relations(ideaValidations, ({ one }) => ({
  idea: one(ideas, {
    fields: [ideaValidations.ideaId],
    references: [ideas.id],
  }),
  ideaVersion: one(ideaVersions, {
    fields: [ideaValidations.ideaVersionId],
    references: [ideaVersions.id],
  }),
  user: one(users, {
    fields: [ideaValidations.userId],
    references: [users.id],
  }),
}));

export const surveysRelations = relations(surveys, ({ one, many }) => ({
  idea: one(ideas, {
    fields: [surveys.ideaId],
    references: [ideas.id],
  }),
  user: one(users, {
    fields: [surveys.userId],
    references: [users.id],
  }),
  responses: many(surveyResponses),
}));

export const surveyResponsesRelations = relations(surveyResponses, ({ one }) => ({
  survey: one(surveys, {
    fields: [surveyResponses.surveyId],
    references: [surveys.id],
  }),
}));

export const paymentTransactionsRelations = relations(paymentTransactions, ({ one }) => ({
  user: one(users, {
    fields: [paymentTransactions.userId],
    references: [users.id],
  }),
}));

export const smokeTestsRelations = relations(smokeTests, ({ one, many }) => ({
  idea: one(ideas, {
    fields: [smokeTests.ideaId],
    references: [ideas.id],
  }),
  user: one(users, {
    fields: [smokeTests.userId],
    references: [users.id],
  }),
  leads: many(smokeTestLeads),
}));

export const smokeTestLeadsRelations = relations(smokeTestLeads, ({ one }) => ({
  smokeTest: one(smokeTests, {
    fields: [smokeTestLeads.smokeTestId],
    references: [smokeTests.id],
  }),
}));
