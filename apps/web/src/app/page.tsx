import Link from 'next/link';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  PILLAR_DEFINITIONS,
} from '@prvo/shared';
import { Wordmark } from '@/components/Wordmark';
import { Button } from '@/components/ui/button';
import { VerdictBadge } from '@/components/ui/verdict-badge';

const SAMPLE_SIGNALS = [
  {
    vector: 'Problem severity',
    source: '18 of 22 warehouse directors report recurring compliance fines.',
    signal: 'P_URGENCY = 0.88',
    tier: 'verdigris' as const,
    label: 'Strong',
  },
  {
    vector: 'Market size & gap',
    source: 'Legacy ERPs lack automated edge telemetry alerts.',
    signal: 'SIG_DELTA = +4.2',
    tier: 'moss' as const,
    label: 'Promising',
  },
  {
    vector: 'Willingness to pay',
    source: '6 LOIs signed at $450/facility/mo; pushback on hardware setup.',
    signal: 'WTP_MED = $450/mo',
    tier: 'ochre' as const,
    label: 'Mixed',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {/* Top Navigation */}
      <header className="border-b border-stone-border bg-paper sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link href="/" aria-label={BRAND_NAME}>
              <Wordmark className="h-7 text-ink" />
            </Link>
            <nav className="hidden md:flex items-center gap-6 text-sm text-ink-muted">
              <a href="#sample-report" className="hover:text-ink transition-colors">
                Sample Verdict
              </a>
              <a href="#the-score" className="hover:text-ink transition-colors">
                The Score
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/signup">
              <Button variant="primary" size="sm" className="bg-vermilion hover:bg-vermilion/90">
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-12 space-y-6">
          <div className="max-w-3xl space-y-4">
            <span className="font-mono text-xs uppercase tracking-wider text-ink-muted block">
              Evidence-first startup validation
            </span>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium tracking-tight text-ink leading-[1.12]">
              {BRAND_TAGLINE}
            </h1>
            <p className="text-base sm:text-lg text-ink-muted leading-relaxed max-w-2xl">
              No cheerleading. Submit your startup idea and get an unsentimental, six-pillar verdict backed by structured market analysis, risk scoring, and clear next proof steps.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link href="/signup">
                <Button variant="primary" size="lg" className="bg-vermilion hover:bg-vermilion/90 gap-2">
                  Validate an idea
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg">
                  Sign in to dashboard
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Sample Report Dossier */}
        <section id="sample-report" className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="border border-stone-border rounded-md bg-stone-card p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-border">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted block">
                  Sample Dossier · Cold-Chain Telemetry SaaS
                </span>
                <h2 className="font-serif text-xl font-semibold text-ink mt-0.5">
                  Validation Verdict
                </h2>
              </div>
              <span className="font-mono text-xs text-ink-muted italic">
                Illustrative example, not a real idea.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pb-6 border-b border-stone-border items-center">
              <div className="md:col-span-4 flex items-center gap-5">
                <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="var(--color-stone-border)"
                      strokeWidth="8"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="var(--color-verdict-moss)"
                      strokeDasharray="263.89"
                      strokeDashoffset="73.88"
                      strokeLinecap="butt"
                      strokeWidth="8"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-2xl font-bold text-ink leading-none">72</span>
                    <span className="font-mono text-[10px] text-ink-muted mt-0.5">/100</span>
                  </div>
                </div>
                <div>
                  <span className="font-mono text-[11px] uppercase text-ink-muted block">
                    Composite Score
                  </span>
                  <span className="font-serif text-base font-semibold text-ink block mt-0.5">
                    Promising Signal
                  </span>
                  <span className="text-xs text-ink-muted block mt-1">
                    Sufficient signal for pilot commitment.
                  </span>
                </div>
              </div>

              <div className="md:col-span-4 md:border-l border-stone-border md:pl-6 space-y-2">
                <span className="font-mono text-[11px] uppercase text-ink-muted block">
                  Verdict Band
                </span>
                <VerdictBadge score={72} tier="moss" label="Promising: test further" />
                <p className="text-xs text-ink leading-relaxed">
                  Clear operational pain in regulated segments. Core risk concentrated in hardware sales cycles.
                </p>
              </div>

              <div className="md:col-span-4 md:border-l border-stone-border md:pl-6 space-y-2">
                <span className="font-mono text-[11px] uppercase text-ink-muted block">
                  Synthesis Confidence
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-ink">Preliminary</span>
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-verdigris" />
                    <span className="w-2.5 h-2.5 rounded-full bg-stone-border" />
                    <span className="w-2.5 h-2.5 rounded-full bg-stone-border" />
                    <span className="w-2.5 h-2.5 rounded-full bg-stone-border" />
                  </div>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Scores based on AI research alone are labeled Preliminary until real customer signal arrives.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-border font-mono text-[11px] uppercase text-ink-muted">
                    <th className="py-2.5 pr-4">Vector</th>
                    <th className="py-2.5 px-4">Observation</th>
                    <th className="py-2.5 px-4">Signal</th>
                    <th className="py-2.5 pl-4 text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-border">
                  {SAMPLE_SIGNALS.map((row) => (
                    <tr key={row.vector}>
                      <td className="py-3 pr-4 font-semibold text-ink">{row.vector}</td>
                      <td className="py-3 px-4 text-ink-muted">{row.source}</td>
                      <td className="py-3 px-4 font-mono text-ink">{row.signal}</td>
                      <td className="py-3 pl-4 text-right">
                        <VerdictBadge tier={row.tier} label={row.label} showScore={false} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Six-Pillar Scoring Architecture */}
        <section id="the-score" className="bg-ink text-paper py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <span className="font-mono text-xs uppercase tracking-wider text-paper/60 block">
                The Score
              </span>
              <h2 className="font-serif text-3xl font-medium text-paper">
                One score. Every piece of evidence behind it.
              </h2>
              <p className="text-sm text-paper/75 leading-relaxed">
                Every idea is graded across six auditable dimensions totaling 100%, with demand signal carrying the heaviest weight.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {PILLAR_DEFINITIONS.map((pillar) => (
                <div
                  key={pillar.key}
                  className="border border-paper/15 rounded-md p-5 space-y-2"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-xs text-paper/60">{pillar.order}</span>
                    <span className="font-mono text-lg font-bold text-paper">
                      {pillar.weight}%
                    </span>
                  </div>
                  <h3 className="font-serif text-lg font-medium text-paper flex items-center gap-2">
                    {pillar.label}
                    {pillar.heaviest && (
                      <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-vermilion text-white">
                        Heaviest
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-paper/70 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-paper/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-mono text-paper/75">
                <CheckCircle2 className="h-4 w-4 text-vermilion shrink-0" />
                <span>Free plan includes up to 3 active ideas with immutable version history.</span>
              </div>
              <Link href="/signup">
                <Button variant="primary" className="bg-vermilion hover:bg-vermilion/90">
                  Create free account
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-border bg-paper py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="font-serif font-bold text-ink">{BRAND_NAME}</span>
            <span>·</span>
            <span>{BRAND_TAGLINE}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-ink transition-colors">
              Log in
            </Link>
            <Link href="/signup" className="hover:text-ink transition-colors">
              Sign up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
