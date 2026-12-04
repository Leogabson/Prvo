'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, Copy, Download, ExternalLink, Pencil, Rocket } from 'lucide-react';
import type { SmokeTest, SmokeTestContent } from '@prvo/shared';
import { apiFetch } from '@/lib/api-client';
import { downloadCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  const [isEditing, setIsEditing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [editContent, setEditContent] = React.useState<SmokeTestContent | null>(null);

  React.useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const activeTest = smokeTests[0] ?? null;

  const startEditing = () => {
    if (!activeTest) return;
    setEditContent({
      ...activeTest.content,
      valueProps: activeTest.content.valueProps.map((vp) => ({ ...vp })),
    });
    setIsEditing(true);
  };

  const handleSaveCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTest || !editContent) return;
    setIsSaving(true);
    try {
      await apiFetch(`/ideas/${ideaId}/smoke-tests/${activeTest.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          headline: editContent.headline.trim(),
          subheadline: editContent.subheadline.trim(),
          ctaLabel: editContent.ctaLabel.trim(),
          priceAnchor: editContent.priceAnchor?.trim() || null,
          valueProps: editContent.valueProps,
        }),
      });
      toast('Smoke-test page copy updated', 'success');
      setIsEditing(false);
      await onSmokeTestUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to save landing-page copy', 'error');
    } finally {
      setIsSaving(false);
    }
  };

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
            onClick={startEditing}
            className="text-xs gap-1.5"
          >
            <Pencil className="h-3 w-3" />
            Edit Copy
          </Button>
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
        {isEditing && editContent ? (
          <form onSubmit={handleSaveCopy} className="space-y-4 p-4 rounded-md border border-stone-border bg-stone/15">
            <div className="space-y-1.5">
              <Label htmlFor="st-edit-headline" className="text-xs">
                Headline
              </Label>
              <Input
                id="st-edit-headline"
                value={editContent.headline}
                onChange={(e) => setEditContent({ ...editContent, headline: e.target.value })}
                required
                minLength={3}
                maxLength={140}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-edit-subheadline" className="text-xs">
                Subheadline
              </Label>
              <Textarea
                id="st-edit-subheadline"
                rows={2}
                value={editContent.subheadline}
                onChange={(e) => setEditContent({ ...editContent, subheadline: e.target.value })}
                required
                minLength={10}
                maxLength={400}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="st-edit-cta" className="text-xs">
                  CTA Button Label
                </Label>
                <Input
                  id="st-edit-cta"
                  value={editContent.ctaLabel}
                  onChange={(e) => setEditContent({ ...editContent, ctaLabel: e.target.value })}
                  required
                  minLength={2}
                  maxLength={50}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="st-edit-price" className="text-xs">
                  Price Anchor (optional)
                </Label>
                <Input
                  id="st-edit-price"
                  value={editContent.priceAnchor || ''}
                  onChange={(e) => setEditContent({ ...editContent, priceAnchor: e.target.value })}
                  maxLength={120}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="font-mono text-[10px] uppercase text-ink-muted block">
                Value Propositions
              </span>
              {editContent.valueProps.map((vp, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    aria-label={`Value prop ${idx + 1} title`}
                    value={vp.title}
                    required
                    minLength={2}
                    maxLength={100}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditContent((prev) =>
                        prev
                          ? {
                              ...prev,
                              valueProps: prev.valueProps.map((item, i) =>
                                i === idx ? { ...item, title: val } : item,
                              ),
                            }
                          : prev,
                      );
                    }}
                  />
                  <Input
                    aria-label={`Value prop ${idx + 1} description`}
                    className="sm:col-span-2"
                    value={vp.description}
                    required
                    minLength={5}
                    maxLength={300}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditContent((prev) =>
                        prev
                          ? {
                              ...prev,
                              valueProps: prev.valueProps.map((item, i) =>
                                i === idx ? { ...item, description: val } : item,
                              ),
                            }
                          : prev,
                      );
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSaving}
                className="bg-vermilion hover:bg-vermilion/90 text-xs"
              >
                {isSaving ? 'Saving...' : 'Save Copy'}
              </Button>
            </div>
          </form>
        ) : null}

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
