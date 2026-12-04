'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, Copy, Download, ExternalLink, MessageSquarePlus, Pencil } from 'lucide-react';
import type { Survey, SurveyQuestion } from '@prvo/shared';
import { apiFetch } from '@/lib/api-client';
import { downloadCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

export interface IdeaSurveyPanelProps {
  ideaId: string;
  surveys: Survey[];
  onSurveyUpdated: () => Promise<void>;
}

export function IdeaSurveyPanel({
  ideaId,
  surveys,
  onSurveyUpdated,
}: IdeaSurveyPanelProps) {
  const { toast } = useToast();
  const [isCreating, setIsCreating] = React.useState(false);
  const [isToggling, setIsToggling] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [origin, setOrigin] = React.useState('');
  const [isEditing, setIsEditing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editQuestions, setEditQuestions] = React.useState<SurveyQuestion[]>([]);

  React.useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const activeSurvey = surveys[0] ?? null;

  const startEditing = () => {
    if (!activeSurvey) return;
    setEditTitle(activeSurvey.title);
    setEditDescription(activeSurvey.description || '');
    setEditQuestions(activeSurvey.questions.map((q) => ({ ...q })));
    setIsEditing(true);
  };

  const handleSaveCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSurvey) return;
    setIsSaving(true);
    try {
      await apiFetch(`/ideas/${ideaId}/surveys/${activeSurvey.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDescription.trim() || null,
          questions: editQuestions,
        }),
      });
      toast('Survey copy updated', 'success');
      setIsEditing(false);
      await onSurveyUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to save survey copy', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateSurvey = async () => {
    setIsCreating(true);
    try {
      await apiFetch(`/ideas/${ideaId}/surveys`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast('Validation survey created — share the link to collect customer signal.', 'success');
      await onSurveyUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to create survey', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!activeSurvey) return;
    setIsToggling(true);
    const nextStatus = activeSurvey.status === 'active' ? 'closed' : 'active';
    try {
      await apiFetch(`/ideas/${ideaId}/surveys/${activeSurvey.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast(`Survey ${nextStatus === 'active' ? 'reopened' : 'closed'}.`, 'success');
      await onSurveyUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update survey', 'error');
    } finally {
      setIsToggling(false);
    }
  };

  const handleCopyLink = async (slug: string) => {
    const url = `${window.location.origin}/s/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast('Survey link copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(`Share link: ${url}`, 'info');
    }
  };

  if (!activeSurvey) {
    return (
      <div className="p-4 rounded-md border border-stone-border bg-paper flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <span className="text-xs font-mono uppercase text-ink-muted block">
            Customer Signal Survey
          </span>
          <p className="text-xs text-ink-muted">
            Collect real buyer pain &amp; willingness-to-pay responses to upgrade your verdict confidence.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCreateSurvey}
          disabled={isCreating}
          className="text-xs gap-1.5 shrink-0"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          {isCreating ? 'Creating...' : 'Create Validation Survey'}
        </Button>
      </div>
    );
  }

  const summary = activeSurvey.signalSummary;
  const leads = activeSurvey.leads ?? [];
  const sharePath = `/s/${activeSurvey.slug}`;

  const handleExportSurveyLeads = () => {
    downloadCsv(
      `${activeSurvey.slug}-survey-contacts.csv`,
      ['Email', 'LOI Opt-In', 'Submitted At'],
      leads.map((l) => [l.email, l.loiOptIn ? 'Yes' : 'No', l.createdAt]),
    );
  };

  return (
    <Card className="border-stone-border bg-paper">
      <CardHeader className="pb-3 border-b border-stone-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase text-ink-muted">
              Customer Signal Survey
            </span>
            <Badge
              variant={activeSurvey.status === 'active' ? 'primary' : 'outline'}
              className="capitalize text-[10px] py-0 px-1.5"
            >
              {activeSurvey.status}
            </Badge>
          </div>
          <CardTitle className="font-serif text-base font-bold text-ink">
            {activeSurvey.title}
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
            onClick={() => handleCopyLink(activeSurvey.slug)}
            className="text-xs gap-1.5"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-verdigris" /> : <Copy className="h-3.5 w-3.5" />}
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
            {activeSurvey.status === 'active' ? 'Close' : 'Reopen'}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-3">
        {isEditing ? (
          <form onSubmit={handleSaveCopy} className="space-y-4 p-4 rounded-md border border-stone-border bg-stone/15">
            <div className="space-y-1.5">
              <Label htmlFor="survey-edit-title" className="text-xs">
                Survey Title
              </Label>
              <Input
                id="survey-edit-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
                minLength={3}
                maxLength={120}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="survey-edit-desc" className="text-xs">
                Intro Description (optional)
              </Label>
              <Input
                id="survey-edit-desc"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                maxLength={500}
              />
            </div>

            <div className="space-y-3">
              <span className="font-mono text-[10px] uppercase text-ink-muted block">
                Questions
              </span>
              {editQuestions.map((q, idx) => (
                <div key={q.id} className="space-y-1">
                  <Label htmlFor={`survey-q-${q.id}`} className="text-xs font-mono text-ink-muted">
                    Q{String(idx + 1).padStart(2, '0')} ({q.type.replace('_', ' ')})
                  </Label>
                  <Textarea
                    id={`survey-q-${q.id}`}
                    rows={2}
                    value={q.prompt}
                    required
                    minLength={3}
                    maxLength={300}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditQuestions((prev) =>
                        prev.map((item) => (item.id === q.id ? { ...item, prompt: val } : item)),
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
            <div className="font-mono text-[10px] uppercase text-ink-muted">Responses</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">
              {summary?.responseCount ?? 0}
            </div>
          </div>
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">Avg Pain (1–5)</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">
              {summary?.avgPainRating !== null && summary?.avgPainRating !== undefined
                ? summary.avgPainRating
                : '—'}
            </div>
          </div>
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">Willing to Pay</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">
              {summary?.willingToPayRate !== null && summary?.willingToPayRate !== undefined
                ? `${summary.willingToPayRate}%`
                : '—'}
            </div>
          </div>
          <div className="p-3 rounded border border-stone-border bg-stone/20">
            <div className="font-mono text-[10px] uppercase text-ink-muted">LOI Opt-ins</div>
            <div className="font-mono text-lg font-bold text-ink mt-0.5">
              {summary?.loiCount ?? 0}
            </div>
          </div>
        </div>

        {summary?.recentFeedback && summary.recentFeedback.length > 0 && (
          <div className="pt-2 border-t border-stone-border space-y-2">
            <div className="font-mono text-[10px] uppercase text-ink-muted">
              Recent Respondent Feedback ({summary.recentFeedback.length})
            </div>
            <ul className="space-y-1.5 text-xs text-ink">
              {summary.recentFeedback.slice(0, 5).map((quote, idx) => (
                <li
                  key={idx}
                  className="p-2.5 rounded border border-stone-border/70 bg-stone/15 italic"
                >
                  &ldquo;{quote}&rdquo;
                </li>
              ))}
            </ul>
          </div>
        )}

        {leads.length > 0 && (
          <div className="pt-2 border-t border-stone-border space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-ink-muted">
                Respondent Contacts &amp; LOIs ({leads.length})
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportSurveyLeads}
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
                    <th className="py-2 px-3">LOI Opt-in</th>
                    <th className="py-2 px-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-border">
                  {leads.map((lead) => (
                    <tr key={lead.id}>
                      <td className="py-2 px-3 font-mono text-ink">{lead.email}</td>
                      <td className="py-2 px-3 font-mono text-ink-muted">
                        {lead.loiOptIn ? 'Yes (LOI)' : 'Updates only'}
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
          {(summary?.responseCount ?? 0) > 0 &&
            ' · Re-run Validation below to incorporate these responses into your score.'}
        </p>
      </CardContent>
    </Card>
  );
}
