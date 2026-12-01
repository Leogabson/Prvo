import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { IdeaSmokeTestPanel } from '../components/idea-smoke-test-panel';
import { ToastProvider } from '../components/ui/toast';
import type { SmokeTest } from '@prvo/shared';

const sampleSmokeTest: SmokeTest = {
  id: 'st-1',
  ideaId: 'idea-1',
  userId: 'user-1',
  slug: 'float-a1b2',
  status: 'active',
  content: {
    headline: 'Float — Cashflow Forecasting',
    subheadline: 'Anticipate cash shortages before they happen.',
    valueProps: [
      { title: 'Fast setup', description: 'Connect in 2 minutes.' },
    ],
    ctaLabel: 'Request Early Access',
    priceAnchor: '₦5,000/month',
  },
  metrics: {
    views: 120,
    ctaClicks: 35,
    leadsCount: 15,
    conversionRate: 12.5,
  },
  leads: [
    {
      id: 'lead-1',
      email: 'pilot@sme.ng',
      name: 'Ada',
      note: 'Want early access',
      createdAt: '2026-12-01T10:30:00.000Z',
    },
  ],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('IdeaSmokeTestPanel Component', () => {
  it('renders create button when no smoke tests exist', () => {
    render(
      <ToastProvider>
        <IdeaSmokeTestPanel
          ideaId="idea-1"
          smokeTests={[]}
          onSmokeTestUpdated={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Create Smoke-Test Page')).toBeTruthy();
  });

  it('renders conversion metrics and public URL when smoke test exists', () => {
    render(
      <ToastProvider>
        <IdeaSmokeTestPanel
          ideaId="idea-1"
          smokeTests={[sampleSmokeTest]}
          onSmokeTestUpdated={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('Float — Cashflow Forecasting')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('35')).toBeTruthy();
    expect(screen.getByText('15')).toBeTruthy();
    expect(screen.getByText('12.5%')).toBeTruthy();
    expect(screen.getByText(/\/p\/float-a1b2/)).toBeTruthy();
    expect(screen.getByText('pilot@sme.ng')).toBeTruthy();
    expect(screen.getByText('Export CSV')).toBeTruthy();
  });
});
