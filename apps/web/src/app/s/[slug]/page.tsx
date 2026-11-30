'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import type { PublicSurvey } from '@prvo/shared';
import { API_URL } from '@/lib/api-client';
import { Wordmark } from '@/components/Wordmark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export default function PublicSurveyPage() {
  const params = useParams();
  const slug = typeof params.slug === 'string' ? params.slug : '';

  const [survey, setSurvey] = React.useState<PublicSurvey | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [answers, setAnswers] = React.useState<Record<string, string | number>>({});
  const [respondentEmail, setRespondentEmail] = React.useState('');
  const [loiOptIn, setLoiOptIn] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/public/surveys/${encodeURIComponent(slug)}`);
        if (!res.ok) {
          if (active) setNotFound(true);
          return;
        }
        const data = (await res.json()) as { survey: PublicSurvey };
        if (active) setSurvey(data.survey);
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!survey) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(
        `${API_URL}/public/surveys/${encodeURIComponent(survey.slug)}/responses`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            answers,
            respondentEmail: respondentEmail.trim(),
            loiOptIn,
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || 'Could not submit your response.');
        return;
      }

      setSubmitted(true);
    } catch {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <header className="border-b border-stone-border bg-paper">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" aria-label="Prvo">
            <Wordmark className="h-6 text-ink" />
          </Link>
          <span className="font-mono text-[11px] uppercase text-ink-muted">
            Validation Survey
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-10">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-ink-muted">Loading survey...</div>
        ) : notFound || !survey ? (
          <div className="border border-stone-border rounded-md bg-stone-card p-8 text-center space-y-3">
            <h1 className="font-serif text-xl font-bold text-ink">Survey not found</h1>
            <p className="text-sm text-ink-muted">
              This validation survey link does not exist or has been removed.
            </p>
          </div>
        ) : survey.status === 'closed' ? (
          <div className="border border-stone-border rounded-md bg-stone-card p-8 text-center space-y-3">
            <h1 className="font-serif text-xl font-bold text-ink">{survey.title}</h1>
            <p className="text-sm text-ink-muted">
              This survey is closed and no longer accepting responses.
            </p>
          </div>
        ) : submitted ? (
          <div className="space-y-6">
            <div className="border border-stone-border rounded-md bg-stone-card p-8 text-center space-y-4">
              <CheckCircle2 className="h-8 w-8 text-verdigris mx-auto" />
              <h1 className="font-serif text-2xl font-bold text-ink">Thank you for your feedback</h1>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Your response has been recorded and will help evaluate whether this product is worth building.
              </p>
            </div>

            <div className="border border-stone-border rounded-md bg-paper p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted block">
                  Powered by Prvo
                </span>
                <h2 className="font-serif text-lg font-semibold text-ink">
                  Have a startup idea of your own?
                </h2>
                <p className="text-xs text-ink-muted max-w-md">
                  Create a validation survey like this in seconds, gather real customer signal, and get an objective 6-pillar verdict before you write code.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link href="/signup">
                  <Button variant="primary" size="sm" className="bg-vermilion hover:bg-vermilion/90">
                    Validate your idea
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="border border-stone-border rounded-md bg-stone-card p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-2 pb-4 border-b border-stone-border">
              <h1 className="font-serif text-2xl font-bold text-ink">{survey.title}</h1>
              {survey.description && (
                <p className="text-sm text-ink-muted leading-relaxed">{survey.description}</p>
              )}
            </div>

            {errorMsg && (
              <div
                className="p-3 text-sm rounded-md border border-vermilion/40 bg-[#FFF5F2] text-vermilion"
                role="alert"
              >
                {errorMsg}
              </div>
            )}

            <div className="space-y-6">
              {survey.questions.map((q, idx) => (
                <div key={q.id} className="space-y-2.5">
                  <Label className="text-sm font-medium text-ink block">
                    <span className="font-mono text-xs text-ink-muted mr-2">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {q.prompt}
                    {q.required && <span className="text-vermilion ml-1">*</span>}
                  </Label>

                  {q.type === 'single_choice' || q.type === 'yes_no' ? (
                    <div className="space-y-2">
                      {(q.options ?? ['Yes', 'No']).map((opt) => {
                        const selected = answers[q.id] === opt;
                        return (
                          <label
                            key={opt}
                            className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer text-sm transition-colors ${
                              selected
                                ? 'border-ink bg-paper font-medium'
                                : 'border-stone-border bg-paper/60 hover:border-ink/40'
                            }`}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              value={opt}
                              checked={selected}
                              required={q.required}
                              onChange={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className="accent-vermilion"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : q.type === 'rating_1_5' ? (
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((num) => {
                        const selected = answers[q.id] === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: num }))
                            }
                            className={`h-10 w-12 rounded-md border font-mono text-sm font-bold transition-colors ${
                              selected
                                ? 'bg-ink text-paper border-ink'
                                : 'bg-paper text-ink border-stone-border hover:border-ink/40'
                            }`}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <Textarea
                      rows={3}
                      value={typeof answers[q.id] === 'string' ? answers[q.id] : ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Your honest thoughts..."
                      required={q.required}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Optional Early Access / LOI Section */}
            <div className="pt-4 border-t border-stone-border space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="respondentEmail" className="text-xs">
                  Email (optional — if you want early access or updates)
                </Label>
                <Input
                  id="respondentEmail"
                  type="email"
                  value={respondentEmail}
                  onChange={(e) => setRespondentEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={loiOptIn}
                  onChange={(e) => setLoiOptIn(e.target.checked)}
                  className="mt-0.5 accent-vermilion"
                />
                <span>
                  I would be open to testing an early pilot or signing a non-binding Letter of Intent if this solves my problem.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="w-full bg-vermilion hover:bg-vermilion/90"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
            </Button>
          </form>
        )}

        {!isLoading && !submitted && (
          <div className="mt-6 text-center text-xs text-ink-muted">
            Powered by{' '}
            <Link href="/" className="font-serif font-semibold text-ink hover:text-vermilion">
              Prvo
            </Link>{' '}
            — Have a startup idea?{' '}
            <Link href="/signup" className="text-verdigris hover:underline font-medium">
              Validate it before you build →
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
