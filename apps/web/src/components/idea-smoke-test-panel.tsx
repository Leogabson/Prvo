'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, Copy, Download, ExternalLink, Rocket } from 'lucide-react';
import type { SmokeTest } from '@prvo/shared';
import { apiFetch } from '@/lib/api-client';
import { downloadCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

export interface IdeaSmokeTestPanelProps {
  ideaId: string;
  smokeTests: SmokeTest[];
  onSmokeTestUpdated: () => Promise<void>;
}

export function IdeaSmokeTestPanel({
  ideaId,
  smokeTests,
  onSmokeTestUpdated,
}: IdeaSmokeTestPanelProps) {
  const { toast } = useToast();
  const [isCreating, setIsCreating] = React.useState(false);
  const [isToggling, setIsToggling] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [origin, setOrigin] = React.useState('');

  React.useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const activeTest = smokeTests[0] ?? null;

  const handleCreate = async () => {
    setIsCreating(true);
    try {
      await apiFetch(`/ideas/${ideaId}/smoke-tests`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast('Smoke-test landing page created — share it to measure conversion.', 'success');
      await onSmokeTestUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to create smoke test', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!activeTest) return;
    setIsToggling(true);
    const nextStatus = activeTest.status === 'active' ? 'paused' : 'active';
    try {
      await apiFetch(`/ideas/${ideaId}/smoke-tests/${activeTest.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast(`Smoke-test page ${nextStatus}.`, 'success');
      await onSmokeTestUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    } finally {
      setIsToggling(false);
    }
  };

  const handleCopy = async (slug: string) => {
    const url = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast('Landing-page link copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(`Share link: ${url}`, 'info');
    }
  };

  if (!activeTest) {
    return (
      <div className="p-4 rounded-md border border-stone-border bg-paper flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <span className="text-xs font-mono uppercase text-ink-muted block">
            Landing-Page Smoke Test
          </span>
          <p className="text-xs text-ink-muted">
            Auto-generate a shareable early-access page to measure real visitor-to-waitlist conversion.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCreate}
          disabled={isCreating}
          className="text-xs gap-1.5 shrink-0"
        >
          <Rocket className="h-3.5 w-3.5" />
          {isCreating ? 'Creating...' : 'Create Smoke-Test Page'}
        </Button>
      </div>
    );
  }

  const sharePath = `/p/${activeTest.slug}`;
  const m = activeTest.metrics;
  const leads = activeTest.leads ?? [];

  const handleExportLeads = () => {
    downloadCsv(
      `${activeTest.slug}-waitlist-leads.csv`,
      ['Email', 'Name', 'Note', 'Captured At'],
      leads.map((l) => [l.email, l.name, l.note, l.createdAt]),
    );
  };

  return (
    <Card className="border-stone-border bg-paper">
      <CardHeader className="pb-3 border-b border-stone-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase text-ink-muted">
              Landing-Page Smoke Test
            </span>
            <Badge
              variant={activeTest.status === 'active' ? 'primary' : 'outline'}
              className="capitalize text-[10px] py-0 px-1.5"
            >
              {activeTest.status}
            </Badge>
          </div>
          <CardTitle className="font-serif text-base font-bold text-ink">
            {activeTest.content.headline}
          </CardTitle>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleCopy(activeTest.slug)}
            className="text-xs gap-1.5"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-verdigris" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied' : 'Copy Link'}
          </Button>
          <Link href={sharePath} target="_blank" rel="noopener noreferrer">
            <Button type="button" variant="outline" size="sm" className="text-xs gap-1.5">
              Open
              <ExternalLink className="h-3 w-3" />
            </Button>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleStatus}
            disabled={isToggling}
            className="text-xs text-ink-muted hover:text-ink"
          >
            {activeTest.status === 'active' ? 'Pause' : 'Resume'}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">Page Views</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">{m.views}</div>
          </div>
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">CTA Clicks</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">{m.ctaClicks}</div>
          </div>
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">Waitlist Leads</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">{m.leadsCount}</div>
          </div>
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">Conversion</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">
              {m.conversionRate !== null ? `${m.conversionRate}%` : '—'}
            </div>
          </div>
        </div>

        {leads.length > 0 && (
          <div className="pt-3 border-t border-stone-border space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-ink-muted">
                Captured Waitlist Leads ({leads.length})
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportLeads}
                className="text-[11px] h-7 px-2.5 gap-1"
              >
                <Download className="h-3 w-3" />
                Export CSV
              </Button>
            </div>
            <div className="overflow-x-auto border border-stone-border rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-border bg-stone/20 font-mono text-[10px] uppercase text-ink-muted">
                    <th className="py-2 px-3">Email</th>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Note</th>
                    <th className="py-2 px-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-border">
                  {leads.map((lead) => (
                    <tr key={lead.id}>
                      <td className="py-2 px-3 font-mono text-ink">{lead.email}</td>
                      <td className="py-2 px-3 text-ink-muted">{lead.name || '—'}</td>
                      <td className="py-2 px-3 text-ink-muted max-w-[220px] truncate">
                        {lead.note || '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-ink-muted text-right whitespace-nowrap">
                        {new Date(lead.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="text-[11px] font-mono text-ink-muted break-all">
          Public URL:{' '}
          <Link
            href={sharePath}
            target="_blank"
            rel="noopener noreferrer"
            className="text-verdigris hover:underline"
          >
            {origin ? `${origin}${sharePath}` : sharePath}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
