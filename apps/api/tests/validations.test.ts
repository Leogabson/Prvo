import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as llmModule from '../src/services/llm.js';
import * as searchModule from '../src/services/search.js';
import { db } from '../src/db/index.js';
import {
  users,
  ideas,
  ideaVersions,
  ideaValidations,
  refreshTokens,
  passwordResetTokens,
} from '../src/db/schema.js';

describe('Validations API Integration Tests', () => {
  const app = createApp();

  let userAToken: string;
  let userBToken: string;

  const validIdeaPayload = {
    title: 'Cold-Chain Telemetry Ledger',
    problem: 'Warehouses incur recurring regulatory fines from manual paper temperature logs.',
    target_customer: 'Mid-market cold storage warehouse directors across North America.',
    solution: 'Automated wireless sensor telemetry with audit-ready compliance ledgers.',
    business_model: 'subscription' as const,
    stage: 'researching' as const,
    industry: 'supply_chain' as const,
    region: 'North America',
    status: 'active' as const,
  };

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(llmModule, 'createLLMService').mockReturnValue(new llmModule.MockLLMProvider());
    vi.spyOn(searchModule, 'createSearchService').mockReturnValue(new searchModule.MockSearchProvider());

    await db.delete(ideaValidations);
    await db.delete(ideaVersions);
    await db.delete(ideas);
    await db.delete(refreshTokens);
    await db.delete(passwordResetTokens);
    await db.delete(users);

    const resA = await request(app).post('/auth/register').send({
      email: 'valA@prvo.test',
      password: 'StrongPassword123!',
      name: 'Validator A',
    });
    userAToken = resA.body.accessToken;

    const resB = await request(app).post('/auth/register').send({
      email: 'valB@prvo.test',
      password: 'StrongPassword123!',
      name: 'Validator B',
    });
    userBToken = resB.body.accessToken;
  });

  afterAll(async () => {
    await db.delete(ideaValidations);
    await db.delete(ideaVersions);
    await db.delete(ideas);
    await db.delete(refreshTokens);
    await db.delete(passwordResetTokens);
    await db.delete(users);
  });

  it('POST /ideas/:id/validations runs validation, stores report, and enriches GET /ideas', async () => {
    const createRes = await request(app)
      .post('/ideas')
      .set('Authorization', `Bearer ${userAToken}`)
      .send(validIdeaPayload);

    const ideaId = createRes.body.idea.id;

    const valRes = await request(app)
      .post(`/ideas/${ideaId}/validations`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ focusPillars: ['demand_signal', 'business_model'] });

    expect(valRes.status).toBe(201);
    expect(valRes.body.validation).toBeDefined();
    expect(valRes.body.validation.status).toBe('completed');
    expect(valRes.body.validation.compositeScore).toBeGreaterThanOrEqual(0);
    expect(valRes.body.validation.report.pillars).toHaveLength(6);

    const listRes = await request(app)
      .get(`/ideas/${ideaId}/validations`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.validations).toHaveLength(1);

    const getIdeaRes = await request(app)
      .get(`/ideas/${ideaId}`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(getIdeaRes.status).toBe(200);
    expect(getIdeaRes.body.latestValidation).toBeDefined();
    expect(getIdeaRes.body.latestValidation.compositeScore).toBe(
      valRes.body.validation.compositeScore,
    );
  });

  it('Authorization: User B receives 404 when accessing or triggering validations on User A idea', async () => {
    const createRes = await request(app)
      .post('/ideas')
      .set('Authorization', `Bearer ${userAToken}`)
      .send(validIdeaPayload);

    const ideaId = createRes.body.idea.id;

    const postRes = await request(app)
      .post(`/ideas/${ideaId}/validations`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({});
    expect(postRes.status).toBe(404);

    const getRes = await request(app)
      .get(`/ideas/${ideaId}/validations`)
      .set('Authorization', `Bearer ${userBToken}`);
    expect(getRes.status).toBe(404);
  });
});
