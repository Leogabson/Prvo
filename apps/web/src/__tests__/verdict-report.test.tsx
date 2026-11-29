import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import * as React from 'react';
import { VerdictReport } from '../components/verdict-report';
import type { IdeaValidation } from '@prvo/shared';

const sampleValidation: IdeaValidation = {
  id: 'val-1',
  ideaId: 'idea-1',
  ideaVersionId: 'ver-1',
  userId: 'user-1',
  status: 'completed',
  modelUsed: 'gemini-3.5-flash',
  compositeScore: 68,
  verdictTier: 'moss',
  verdictLabel: 'Promising Signal',
  confidence: 'preliminary',
  errorMessage: null,
  completedAt: '2026-11-29T12:00:00.000Z',
  createdAt: '2026-11-29T12:00:00.000Z',
  updatedAt: '2026-11-29T12:00:00.000Z',
  report: {
    compositeScore: 68,
    verdictTier: 'moss',
    verdictLabel: 'Promising Signal',
    verdictSummary:
      'Clear operational pain in mid-market cold-chain facilities. Hardware provisioning cycles require validation.',
    leadAnalystNote:
      'Secure 5 signed letters of intent with sensor-lease pricing before building hardware integrations.',
    confidence: 'preliminary',
    confidenceNote: 'Preliminary — based on AI synthesis only; no live customer telemetry yet.',
    focusPillars: ['demand_signal'],
    pillars: [
      {
        key: 'problem_severity',
        label: 'Problem severity',
        weight: 20,
        score: 78,
        tier: 'moss',
        signal: 'P_URGENCY = 0.78',
        observation: 'Regulatory fines create urgent compliance pain.',
        risks: ['Fines vary by jurisdiction.'],
        recommendations: ['Verify penalty frequency with 10 warehouse directors.'],
      },
      {
        key: 'market_size',
        label: 'Market size and growth',
        weight: 15,
        score: 65,
        tier: 'moss',
        signal: 'TAM_GROWTH = +12%',
        observation: 'Steady growth in cold-chain logistics.',
        risks: ['Fragmented regional operators.'],
        recommendations: ['Estimate serviceable facilities in target region.'],
      },
      {
        key: 'competition',
        label: 'Competition and differentiation',
        weight: 15,
        score: 62,
        tier: 'moss',
        signal: 'COMP_GAP = MODERATE',
        observation: 'Legacy ERPs lack automated edge alerts.',
        risks: ['Incumbents could bundle basic sensors.'],
        recommendations: ['Teardown top 3 cold-chain monitoring vendors.'],
      },
      {
        key: 'demand_signal',
        label: 'Demand signal',
        weight: 25,
        score: 55,
        tier: 'ochre',
        signal: 'LOI_COUNT = 0',
        observation: 'No direct buyer commitments recorded yet.',
        risks: ['Unvalidated willingness to switch.'],
        recommendations: ['Collect 5 LOIs at target monthly price.'],
      },
      {
        key: 'feasibility',
        label: 'Feasibility',
        weight: 10,
        score: 80,
        tier: 'verdigris',
        signal: 'TECH_BARRIER = LOW',
        observation: 'Off-the-shelf BLE sensors are readily available.',
        risks: ['Battery life in sub-zero environments.'],
        recommendations: ['Run 30-day freezer battery benchmark.'],
      },
      {
        key: 'business_model',
        label: 'Business model viability',
        weight: 15,
        score: 70,
        tier: 'moss',
        signal: 'PAYBACK = 4mo',
        observation: 'Recurring SaaS + sensor lease fits OPEX budgets.',
        risks: ['Upfront hardware capex.'],
        recommendations: ['Test zero-upfront lease pricing.'],
      },
    ],
    keyRisks: ['Long enterprise procurement cycles.', 'Hardware provisioning cost.'],
    nextSteps: ['Run 10 buyer interviews.', 'Test pricing page with LOI CTA.'],
    evidenceSources: [
      {
        title: 'Cold Chain Monitoring Market Outlook',
        url: 'https://example.com/cold-chain-outlook',
        snippet: 'Automated compliance telemetry adoption increased 22% across regional warehouses.',
        query: 'cold chain compliance',
      },
    ],
  },
};

describe('VerdictReport Component', () => {
  it('renders composite score, verdict label, confidence, and all 6 pillars', () => {
    render(<VerdictReport validation={sampleValidation} versionNumber={1} />);

    expect(screen.getByText('68')).toBeTruthy();
    expect(screen.getAllByText('Promising Signal').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Preliminary')).toBeTruthy();
    expect(screen.getByText('Problem severity')).toBeTruthy();
    expect(screen.getByText('Market size and growth')).toBeTruthy();
    expect(screen.getByText('Competition and differentiation')).toBeTruthy();
    expect(screen.getByText('Demand signal')).toBeTruthy();
    expect(screen.getByText('Feasibility')).toBeTruthy();
    expect(screen.getByText('Business model viability')).toBeTruthy();
    expect(screen.getByText('Focus')).toBeTruthy();
    expect(screen.getByText('Cold Chain Monitoring Market Outlook')).toBeTruthy();
  });

  it('expands pillar details when clicked to show risks and actions', () => {
    render(<VerdictReport validation={sampleValidation} versionNumber={1} />);

    const pillarButton = screen.getByText('Problem severity').closest('button')!;
    fireEvent.click(pillarButton);

    expect(screen.getByText('Fines vary by jurisdiction.')).toBeTruthy();
    expect(
      screen.getByText('Verify penalty frequency with 10 warehouse directors.'),
    ).toBeTruthy();
  });

  it('renders error state when validation failed', () => {
    render(
      <VerdictReport
        validation={{
          ...sampleValidation,
          status: 'failed',
          report: null,
          errorMessage: 'Gemini quota exceeded',
        }}
      />,
    );

    expect(screen.getByText('Validation Run Failed')).toBeTruthy();
    expect(screen.getByText('Gemini quota exceeded')).toBeTruthy();
  });
});
