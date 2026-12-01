import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { IdeaSurveyPanel } from '../components/idea-survey-panel';
import { ToastProvider } from '../components/ui/toast';
import type { Survey } from '@prvo/shared';

const sampleSurvey: Survey = {
  id: 'survey-1',
  ideaId: 'idea-1',
  userId: 'user-1',
  slug: 'campusfix-a4f9',
  title: 'CampusFix — Customer Signal Check',
  description: 'Quick 60-second feedback.',
  status: 'active',
  questions: [],
  signalSummary: {
    responseCount: 8,
    loiCount: 3,
    avgPainRating: 4.4,
    willingToPayRate: 63,
    recentFeedback: ['Requests get lost on paper forms.'],
    questionBreakdowns: [],
  },
  leads: [
    {
      id: 'resp-1',
      email: 'director@campus.edu',
      loiOptIn: true,
      createdAt: '2026-12-01T10:30:00.000Z',
    },
  ],
  createdAt: '2026-11-29T12:00:00.000Z',
  updatedAt: '2026-11-29T12:00:00.000Z',
};

describe('IdeaSurveyPanel Component', () => {
  it('renders create button when no surveys exist', () => {
    render(
      <ToastProvider>
        <IdeaSurveyPanel ideaId="idea-1" surveys={[]} onSurveyUpdated={vi.fn()} />
      </ToastProvider>,
    );

    expect(screen.getByText('Create Validation Survey')).toBeTruthy();
  });

  it('renders live response metrics and shareable link when survey exists', () => {
    render(
      <ToastProvider>
        <IdeaSurveyPanel
          ideaId="idea-1"
          surveys={[sampleSurvey]}
          onSurveyUpdated={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('CampusFix — Customer Signal Check')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(screen.getByText('4.4')).toBeTruthy();
    expect(screen.getByText('63%')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText(/\/s\/campusfix-a4f9/)).toBeTruthy();
    expect(screen.getByText(/Requests get lost on paper forms\./)).toBeTruthy();
    expect(screen.getByText('director@campus.edu')).toBeTruthy();
  });
});
