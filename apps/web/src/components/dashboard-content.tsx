'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus, Archive, RotateCcw, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api-client';
import { Navbar } from '@/components/navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { VerdictBadge } from '@/components/ui/verdict-badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import type { Idea } from '@prvo/shared';

export function DashboardContent() {
  const { user, usage, refreshMe } = useAuth();
  const { toast } = useToast();
  const [ideas, setIdeas] = React.useState<Idea[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'draft' | 'archived'>('all');

  const [dialogAction, setDialogAction] = React.useState<{
    type: 'archive' | 'restore' | 'delete';
    idea: Idea;
  } | null>(null);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const fetchIdeas = React.useCallback(async () => {
    try {
      const url = statusFilter === 'all' ? '/ideas' : `/ideas?status=${statusFilter}`;
      const data = await apiFetch<{ ideas: Idea[] }>(url);
      setIdeas(data.ideas);
    } catch {
      toast('Failed to load ideas', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, toast]);

  React.useEffect(() => {
    fetchIdeas();
  }, [fetchIdeas]);

  const handleConfirmAction = async () => {
    if (!dialogAction) return;
    setIsProcessing(true);
    const { type, idea } = dialogAction;

    try {
      if (type === 'archive') {
        await apiFetch(`/ideas/${idea.id}/archive`, { method: 'POST' });
        toast(`"${idea.title}" archived.`, 'success');
      } else if (type === 'restore') {
        await apiFetch(`/ideas/${idea.id}/restore`, { method: 'POST' });
        toast(`"${idea.title}" restored.`, 'success');
      } else if (type === 'delete') {
        await apiFetch(`/ideas/${idea.id}`, { method: 'DELETE' });
        toast(`"${idea.title}" deleted.`, 'success');
      }
      setDialogAction(null);
      await fetchIdeas();
      await refreshMe();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Action failed';
      toast(msg, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const isLimitReached = usage ? usage.activeIdeas >= usage.limit : false;
  const validatedCount = ideas.filter(
    (i) => i.latestValidation?.status === 'completed' && i.latestValidation.compositeScore !== null,
  ).length;
  const highestScore = ideas.reduce<number | null>((max, i) => {
    const score = i.latestValidation?.compositeScore;
    if (typeof score !== 'number') return max;
    return max === null || score > max ? score : max;
  }, null);

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        {/* Editorial Masthead & Action Row */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-ink/15">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                Validation Ledger
              </span>
              <span className="text-ink-muted/50">·</span>
              <span className="font-mono text-[11px] uppercase tracking-wider text-verdigris font-semibold">
                {user?.plan || 'free'} plan
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
              Dashboard
            </h1>
            <p className="text-sm text-ink-muted max-w-xl">
              {usage ? (
                <span className="font-mono text-xs">
                  {usage.activeIdeas} of {usage.limit} ideas used
                </span>
              ) : (
                'Track your validation verdicts, market evidence, and customer demand signals.'
              )}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            {isLimitReached ? (
              <>
                <div className="flex items-center gap-2.5">
                  <Button
                    variant="outline"
                    disabled
                    className="opacity-50 cursor-not-allowed gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Idea
                  </Button>
                  <Link href="/settings#billing">
                    <Button
                      variant="primary"
                      className="bg-vermilion hover:bg-vermilion/90 gap-1.5 text-xs"
                    >
                      Upgrade to Pro
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
                <p className="text-xs text-ink-muted">
                  You have used all {usage?.limit} ideas on the {user?.plan || 'free'} plan.
                </p>
              </>
            ) : (
              <Link href="/ideas/new">
                <Button
                  variant="primary"
                  className="bg-vermilion hover:bg-vermilion/90 gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Idea
                </Button>
              </Link>
            )}
          </div>
        </section>

        {/* Tabular Portfolio Telemetry Strip */}
        <section
          aria-label="Portfolio summary"
          className="grid grid-cols-2 lg:grid-cols-4 border border-stone-border rounded-md bg-stone-card divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-stone-border"
        >
          <div className="p-4 sm:p-5 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted block">
              Slot Allocation
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
              {usage ? `${usage.activeIdeas}/${usage.limit}` : '—'}
            </div>
            <div className="w-full h-1 bg-stone-border rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-vermilion transition-all"
                style={{
                  width: `${
                    usage && usage.limit > 0
                      ? Math.min(100, Math.round((usage.activeIdeas / usage.limit) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1 border-l border-stone-border sm:border-l-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted block">
              Dossiers Listed
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
              {ideas.length}
            </div>
            <span className="text-[11px] text-ink-muted block">
              {statusFilter === 'all' ? 'Across all statuses' : `Filtered: ${statusFilter}`}
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted block">
              Verdicts Issued
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
              {validatedCount}
            </div>
            <span className="text-[11px] text-ink-muted block">
              {ideas.length - validatedCount} awaiting synthesis
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-1 border-l border-stone-border sm:border-l-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted block">
              Top Prvo Score
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
              {highestScore !== null ? `${highestScore}/100` : '—'}
            </div>
            <Link
              href="/settings#billing"
              className="text-[11px] font-mono text-verdigris hover:underline inline-block"
            >
              {user?.plan === 'pro' ? 'Pro tier active' : 'Manage plan →'}
            </Link>
          </div>
        </section>

        {/* Editorial Underline Filter Tabs */}
        <div className="flex items-center justify-between border-b border-stone-border">
          <div className="flex items-center gap-6 overflow-x-auto">
            {(['all', 'active', 'draft', 'archived'] as const).map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`pb-3 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-vermilion text-ink font-semibold'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
          <span className="hidden sm:inline-block font-mono text-[11px] text-ink-muted pb-3">
            Newest first
          </span>
        </div>

        {/* Dossier Grid or Empty State */}
        {isLoading ? (
          <div className="py-16 text-center text-xs font-mono text-ink-muted">
            Loading validation ledger...
          </div>
        ) : ideas.length === 0 ? (
          <div className="p-10 sm:p-12 text-center rounded-md border border-stone-border bg-stone-card space-y-4 max-w-md mx-auto my-8">
            <div className="w-10 h-10 rounded-full border border-stone-border bg-paper text-ink mx-auto flex items-center justify-center font-serif text-lg font-bold">
              P
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif text-xl font-semibold text-ink">No ideas found</h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                {statusFilter === 'all'
                  ? 'Submit your first startup idea to begin evidence-based validation.'
                  : `No ideas found in "${statusFilter}".`}
              </p>
            </div>
            {statusFilter === 'all' && !isLimitReached && (
              <Link href="/ideas/new" className="inline-block pt-1">
                <Button variant="primary" className="bg-vermilion hover:bg-vermilion/90">
                  Create your first idea
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {ideas.map((idea, index) => {
              const currentVer = idea.currentVersion || idea.current_version;
              const latestVal = idea.latestValidation;
              const hasScore =
                latestVal &&
                latestVal.status === 'completed' &&
                latestVal.compositeScore !== null;
              const indexLabel = String(index + 1).padStart(2, '0');
              const formattedDate = new Date(
                idea.createdAt || idea.created_at || Date.now(),
              ).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              });

              return (
                <article
                  key={idea.id}
                  className="group flex flex-col justify-between rounded-md border border-stone-border bg-stone-card hover:border-ink/40 transition-colors"
                >
                  {/* Top Ruled Dossier Header */}
                  <div className="px-5 py-3 border-b border-stone-border flex items-center justify-between gap-2 text-[11px] font-mono text-ink-muted">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-ink">NO. {indexLabel}</span>
                      <span>·</span>
                      <Badge
                        variant={idea.status === 'active' ? 'primary' : 'outline'}
                        className="capitalize text-[10px] py-0 px-1.5"
                      >
                        {idea.status}
                      </Badge>
                      {currentVer && (
                        <span className="capitalize truncate">
                          {currentVer.stage.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0">{formattedDate}</span>
                  </div>

                  {/* Main Body */}
                  <div className="p-5 flex-1 space-y-3">
                    <h2 className="font-serif text-xl font-semibold text-ink leading-snug line-clamp-2">
                      <Link
                        href={`/ideas/${idea.id}`}
                        className="hover:text-vermilion transition-colors"
                      >
                        {idea.title}
                      </Link>
                    </h2>

                    {currentVer && (
                      <p className="text-xs text-ink-muted leading-relaxed line-clamp-3">
                        {currentVer.problem}
                      </p>
                    )}
                  </div>

                  {/* Verdict Readout & Actions Footer */}
                  <div className="px-5 pb-4 pt-3 border-t border-stone-border/70 space-y-3.5 bg-paper/50 rounded-b-md">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-ink-muted uppercase text-[10px] tracking-wider">
                        Verdict
                      </span>
                      {hasScore ? (
                        <VerdictBadge
                          score={latestVal.compositeScore!}
                          {...(latestVal.verdictTier ? { tier: latestVal.verdictTier } : {})}
                        />
                      ) : (
                        <span className="text-ink-muted">No score yet</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-border/60">
                      <Link
                        href={`/ideas/${idea.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:text-vermilion transition-colors"
                      >
                        <span>Open dossier</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>

                      <div className="flex items-center gap-1">
                        {idea.status === 'archived' ? (
                          <button
                            type="button"
                            onClick={() => setDialogAction({ type: 'restore', idea })}
                            title="Restore idea"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono text-verdigris hover:bg-stone/40 transition-colors"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Restore</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDialogAction({ type: 'archive', idea })}
                            title="Archive idea"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono text-ink-muted hover:text-ink hover:bg-stone/40 transition-colors"
                          >
                            <Archive className="h-3 w-3" />
                            <span>Archive</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDialogAction({ type: 'delete', idea })}
                          title="Delete idea"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono text-vermilion hover:bg-verdict-brick-bg transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Confirmation Dialog */}
        <ConfirmDialog
          isOpen={Boolean(dialogAction)}
          onClose={() => setDialogAction(null)}
          onConfirm={handleConfirmAction}
          isLoading={isProcessing}
          variant={dialogAction?.type === 'delete' ? 'danger' : 'default'}
          title={
            dialogAction?.type === 'archive'
              ? 'Archive idea'
              : dialogAction?.type === 'restore'
              ? 'Restore idea'
              : 'Delete idea'
          }
          description={
            dialogAction?.type === 'archive'
              ? `Are you sure you want to archive "${dialogAction?.idea.title}"? This will free up an active idea slot.`
              : dialogAction?.type === 'restore'
              ? `Restore "${dialogAction?.idea.title}" to active status? This consumes an active idea slot.`
              : `Permanently delete "${dialogAction?.idea.title}"? This action cannot be undone.`
          }
          confirmLabel={
            dialogAction?.type === 'archive'
              ? 'Archive'
              : dialogAction?.type === 'restore'
              ? 'Restore'
              : 'Delete'
          }
        />
      </main>
    </div>
  );
}
