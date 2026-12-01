'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { PublicSmokeTest } from '@prvo/shared';
import { API_URL } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function PublicSmokeTestPage() {
  const params = useParams();
  const slug = typeof params.slug === 'string' ? params.slug : '';

  const [pageData, setPageData] = React.useState<PublicSmokeTest | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [showSignup, setShowSignup] = React.useState(false);
  const [email, setEmail] = React.useState('');
  const [name, setName] = React.useState('');
  const [note, setNote] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/public/smoke-tests/${encodeURIComponent(slug)}`);
        if (!res.ok) {
          if (active) setNotFound(true);
          return;
        }
        const data = (await res.json()) as { smokeTest: PublicSmokeTest };
        if (active) {
          setPageData(data.smokeTest);
          if (data.smokeTest.status === 'active') {
            fetch(`${API_URL}/public/smoke-tests/${encodeURIComponent(slug)}/view`, {
              method: 'POST',
            }).catch(() => {});
          }
        }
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

  const handleCtaClick = () => {
    setShowSignup(true);
    if (slug) {
      fetch(`${API_URL}/public/smoke-tests/${encodeURIComponent(slug)}/cta-click`, {
        method: 'POST',
      }).catch(() => {});
    }
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageData) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(
        `${API_URL}/public/smoke-tests/${encodeURIComponent(pageData.slug)}/leads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            name: name.trim(),
            note: note.trim(),
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || 'Could not save your request.');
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
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-20">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-ink-muted">Loading...</div>
        ) : notFound || !pageData ? (
          <div className="border border-stone-border rounded-md bg-stone-card p-8 text-center space-y-3">
            <h1 className="font-serif text-xl font-bold text-ink">Page not found</h1>
            <p className="text-sm text-ink-muted">
              This early-access page does not exist or has been removed.
            </p>
          </div>
        ) : pageData.status === 'paused' ? (
          <div className="border border-stone-border rounded-md bg-stone-card p-8 text-center space-y-3">
            <h1 className="font-serif text-2xl font-bold text-ink">
              {pageData.content.headline}
            </h1>
            <p className="text-sm text-ink-muted">
              Early-access signups for this product are currently paused.
            </p>
          </div>
        ) : (
          <div className="space-y-12">
            {/* Hero */}
            <section className="space-y-5 max-w-2xl">
              <span className="font-mono text-xs uppercase tracking-wider text-verdigris font-semibold block">
                Early Access Pilot
              </span>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-ink leading-[1.12]">
                {pageData.content.headline}
              </h1>
              <p className="text-base sm:text-lg text-ink-muted leading-relaxed">
                {pageData.content.subheadline}
              </p>

              {pageData.content.priceAnchor && (
                <div className="inline-block px-3 py-1.5 rounded-md border border-stone-border bg-stone-card font-mono text-xs text-ink">
                  Planned pricing: {pageData.content.priceAnchor}
                </div>
              )}

              {!showSignup && !submitted && (
                <div className="pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={handleCtaClick}
                    className="bg-vermilion hover:bg-vermilion/90 gap-2"
                  >
                    {pageData.content.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </section>

            {/* Lead Capture Form */}
            {(showSignup || submitted) && (
              <section className="border border-stone-border rounded-md bg-stone-card p-6 sm:p-8 max-w-lg">
                {submitted ? (
                  <div className="space-y-3 text-center py-4">
                    <CheckCircle2 className="h-8 w-8 text-verdigris mx-auto" />
                    <h2 className="font-serif text-xl font-bold text-ink">
                      You&apos;re on the early-access list
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Thanks for your interest — we&apos;ll reach out as soon as pilot onboarding opens.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleLeadSubmit} className="space-y-4">
                    <h2 className="font-serif text-lg font-semibold text-ink">
                      {pageData.content.ctaLabel}
                    </h2>

                    {errorMsg && (
                      <div
                        className="p-3 text-xs rounded-md border border-vermilion/40 bg-[#FFF5F2] text-vermilion"
                        role="alert"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="lead-email">Work or personal email *</Label>
                      <Input
                        id="lead-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="lead-name">Name (optional)</Label>
                      <Input
                        id="lead-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ada Lovelace"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="lead-note">What problem are you hoping this solves? (optional)</Label>
                      <Input
                        id="lead-note"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Brief context..."
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      disabled={isSubmitting}
                      className="w-full bg-vermilion hover:bg-vermilion/90"
                    >
                      {isSubmitting ? 'Submitting...' : 'Confirm Early Access'}
                    </Button>
                  </form>
                )}
              </section>
            )}

            {/* Value Props */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-6 border-t border-stone-border">
              {pageData.content.valueProps.map((vp, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-md border border-stone-border bg-stone-card space-y-2"
                >
                  <span className="font-mono text-xs text-ink-muted">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-serif text-base font-semibold text-ink">{vp.title}</h3>
                  <p className="text-xs text-ink-muted leading-relaxed">{vp.description}</p>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-stone-border bg-paper py-6">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center text-xs text-ink-muted">
          Validation page hosted on{' '}
          <Link href="/" className="font-serif font-semibold text-ink hover:text-vermilion">
            Prvo
          </Link>{' '}
          —{' '}
          <Link href="/signup" className="text-verdigris hover:underline">
            Test your own startup idea →
          </Link>
        </div>
      </footer>
    </div>
  );
}
