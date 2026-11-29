'use client';

import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Globe,
  ShieldAlert,
} from 'lucide-react';
import type {
  ConfidenceLevel,
  IdeaValidation,
  PillarScore,
  VerdictTier,
} from '@prvo/shared';
import { VerdictBadge } from '@/components/ui/verdict-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const TIER_STROKE_COLORS: Record<VerdictTier, string> = {
  brick: 'var(--color-verdict-brick)',
  ochre: 'var(--color-verdict-ochre)',
  moss: 'var(--color-verdict-moss)',
  verdigris: 'var(--color-verdict-verdigris)',
};

const TIER_BAR_CLASSES: Record<VerdictTier, string> = {
  brick: 'bg-verdict-brick',
  ochre: 'bg-verdict-ochre',
  moss: 'bg-verdict-moss',
  verdigris: 'bg-verdict-verdigris',
};

const CONFIDENCE_DOTS: Record<ConfidenceLevel, number> = {
  preliminary: 1,
  low: 2,
  medium: 3,
  high: 4,
};

const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  preliminary: 'Preliminary',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

function PillarRow({
  pillar,
  isFocused,
}: {
  pillar: PillarScore;
  isFocused: boolean;
}) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <div className="border-b border-stone-border last:border-b-0">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full text-left py-4 px-4 hover:bg-stone/30 transition-colors flex flex-col gap-3"
        aria-expanded={expanded}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Pillar Name & Weight */}
          <div className="md:col-span-4 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-ink">{pillar.label}</span>
              <span className="font-mono text-[11px] text-ink-muted">
                {pillar.weight}%
              </span>
              {isFocused && (
                <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                  Focus
                </Badge>
              )}
            </div>
            <p className="text-xs text-ink-muted line-clamp-2">{pillar.observation}</p>
          </div>

          {/* Signal Tag */}
          <div className="md:col-span-3">
            <span className="inline-block font-mono text-xs text-ink bg-stone/40 border border-stone-border rounded px-2 py-0.5">
              {pillar.signal}
            </span>
          </div>

          {/* Score Bar */}
          <div className="md:col-span-3 flex items-center gap-3">
            <div className="flex-1 h-1.5 bg-stone/60 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${TIER_BAR_CLASSES[pillar.tier]}`}
                style={{ width: `${pillar.score}%` }}
              />
            </div>
            <span className="font-mono text-xs font-bold text-ink w-12 text-right tabular-nums">
              {pillar.score}/100
            </span>
          </div>

          {/* Verdict & Expand */}
          <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
            <VerdictBadge tier={pillar.tier} showScore={false} className="text-[11px] px-2 py-0.5" />
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-ink-muted shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-ink-muted shrink-0" />
            )}
          </div>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-1 bg-stone/20 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-stone-border/50">
          <div className="space-y-1.5">
            <div className="font-mono uppercase text-[11px] text-ink-muted">
              Pillar Risks
            </div>
            {pillar.risks.length > 0 ? (
              <ul className="space-y-1 text-ink list-disc list-inside">
                {pillar.risks.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-muted">No specific risks recorded.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="font-mono uppercase text-[11px] text-ink-muted">
              Recommended Proof Actions
            </div>
            {pillar.recommendations.length > 0 ? (
              <ul className="space-y-1 text-ink list-disc list-inside">
                {pillar.recommendations.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-muted">No specific actions recorded.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export interface VerdictReportProps {
  validation: IdeaValidation;
  versionNumber?: number | undefined;
}

export function VerdictReport({ validation, versionNumber }: VerdictReportProps) {
  const report = validation.report;

  if (validation.status === 'failed') {
    return (
      <Card className="border-verdict-brick bg-verdict-brick-bg">
        <CardContent className="p-5 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-verdict-brick shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="font-serif text-base font-semibold text-verdict-brick">
              Validation Run Failed
            </h3>
            <p className="text-xs text-ink">
              {validation.errorMessage || 'An error occurred while synthesizing the verdict.'}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!report) {
    return (
      <Card className="border-stone-border bg-paper">
        <CardContent className="p-6 text-center text-xs font-mono text-ink-muted">
          Validation status: {validation.status}
        </CardContent>
      </Card>
    );
  }

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - report.compositeScore / 100);
  const activeDots = CONFIDENCE_DOTS[report.confidence] ?? 1;
  const focusSet = new Set(report.focusPillars ?? []);

  return (
    <div className="space-y-6">
      {/* Upper Dossier Card */}
      <Card className="border-stone-border bg-paper">
        <CardHeader className="pb-4 border-b border-stone-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted block">
              Prvo Evidence &amp; Verdict Dossier
            </span>
            <CardTitle className="font-serif text-xl font-bold text-ink">
              Validation Verdict
            </CardTitle>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-ink-muted">
            {typeof versionNumber === 'number' && (
              <>
                <span>Version {versionNumber}</span>
                <span>·</span>
              </>
            )}
            <span>Prvo Score</span>
            {validation.completedAt && (
              <>
                <span>·</span>
                <span>
                  {new Date(validation.completedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          {/* 3-Column Metrics Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pb-6 border-b border-stone-border items-center">
            {/* Score Ring */}
            <div className="md:col-span-4 flex items-center gap-5">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="var(--color-stone-border)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={TIER_STROKE_COLORS[report.verdictTier]}
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    strokeWidth="8"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-2xl font-bold leading-none text-ink tabular-nums">
                    {report.compositeScore}
                  </span>
                  <span className="font-mono text-[10px] text-ink-muted mt-0.5">/100</span>
                </div>
              </div>
              <div>
                <span className="font-mono text-[11px] uppercase text-ink-muted block">
                  Composite Score
                </span>
                <span className="font-serif text-base font-semibold text-ink block mt-0.5">
                  {report.verdictLabel}
                </span>
                <span className="text-xs text-ink-muted block mt-1">
                  Weighted across 6 empirical pillars.
                </span>
              </div>
            </div>

            {/* Verdict Badge & Summary */}
            <div className="md:col-span-4 md:border-l border-stone-border md:pl-6 space-y-2">
              <span className="font-mono text-[11px] uppercase text-ink-muted block">
                Verdict Band
              </span>
              <VerdictBadge
                score={report.compositeScore}
                tier={report.verdictTier}
                label={report.verdictLabel}
              />
              <p className="text-xs text-ink leading-relaxed">{report.verdictSummary}</p>
            </div>

            {/* Confidence Metrology */}
            <div className="md:col-span-4 md:border-l border-stone-border md:pl-6 space-y-2">
              <span className="font-mono text-[11px] uppercase text-ink-muted block">
                Synthesis Confidence
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-bold text-ink">
                  {CONFIDENCE_LABELS[report.confidence]}
                </span>
                <div
                  className="flex items-center gap-1.5"
                  aria-label={`Confidence ${activeDots} of 4`}
                >
                  {[1, 2, 3, 4].map((dot) => (
                    <span
                      key={dot}
                      className={`w-2.5 h-2.5 rounded-full ${
                        dot <= activeDots ? 'bg-verdigris' : 'bg-stone-border'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                {report.confidenceNote}
              </p>
            </div>
          </div>

          {/* Lead Analyst Verdict Callout */}
          <div className="p-4 rounded-md border border-stone-border bg-stone/25 flex items-start gap-3">
            <ClipboardCheck className="h-5 w-5 text-verdigris shrink-0 mt-0.5" />
            <div className="text-xs text-ink leading-relaxed">
              <span className="font-semibold">Lead Analyst Directive: </span>
              {report.leadAnalystNote}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 6-Pillar Criteria Decomposition */}
      <Card className="border-stone-border bg-paper">
        <CardHeader className="pb-3 border-b border-stone-border flex flex-row items-center justify-between">
          <CardTitle className="font-serif text-lg font-bold text-ink">
            Six-Pillar Score Decomposition
          </CardTitle>
          <span className="font-mono text-[11px] uppercase text-ink-muted">
            Click any pillar for risks &amp; actions
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {report.pillars.map((pillar) => (
            <PillarRow
              key={pillar.key}
              pillar={pillar}
              isFocused={focusSet.has(pillar.key)}
            />
          ))}
        </CardContent>
      </Card>

      {/* Key Risks & Next Proof Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-stone-border bg-paper">
          <CardHeader className="pb-3 border-b border-stone-border">
            <CardTitle className="font-serif text-base font-bold text-ink flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-verdict-ochre" />
              Key Risks &amp; Blind Spots
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <ul className="space-y-2.5 text-xs text-ink leading-relaxed">
              {report.keyRisks.map((risk, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-ink-muted shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="border-stone-border bg-paper">
          <CardHeader className="pb-3 border-b border-stone-border">
            <CardTitle className="font-serif text-base font-bold text-ink flex items-center gap-2">
              <ArrowRight className="h-4 w-4 text-verdigris" />
              Recommended Proof Steps
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <ul className="space-y-2.5 text-xs text-ink leading-relaxed">
              {report.nextSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-verdigris font-bold shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Live Market & Competitor Evidence Sources */}
      {report.evidenceSources && report.evidenceSources.length > 0 && (
        <Card className="border-stone-border bg-paper">
          <CardHeader className="pb-3 border-b border-stone-border flex flex-row items-center justify-between">
            <CardTitle className="font-serif text-base font-bold text-ink flex items-center gap-2">
              <Globe className="h-4 w-4 text-verdigris" />
              Market &amp; Competitor Evidence Sources
            </CardTitle>
            <span className="font-mono text-[11px] uppercase text-ink-muted">
              {report.evidenceSources.length} {report.evidenceSources.length === 1 ? 'source' : 'sources'}
            </span>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-stone-border">
            {report.evidenceSources.map((source, idx) => (
              <div key={`${source.url}-${idx}`} className="p-4 space-y-1.5 hover:bg-stone/20 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-verdigris hover:underline inline-flex items-center gap-1.5"
                  >
                    <span>{source.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">
                  {source.snippet}
                </p>
                <div className="font-mono text-[11px] text-ink-muted/80 truncate">
                  {source.url}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
