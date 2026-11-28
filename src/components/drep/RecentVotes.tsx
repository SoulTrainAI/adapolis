'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import type { RecentVote, VoteOutcome } from '@/lib/drep/recent-votes';

const CHIP: Record<VoteOutcome, { label: string; className: string }> = {
  yes: { label: 'Yes', className: 'bg-emerald-900/50 text-emerald-300' },
  no: { label: 'No', className: 'bg-red-900/50 text-red-300' },
  abstain: { label: 'Abstain', className: 'bg-slate-700/60 text-slate-200' },
  missed: { label: "Didn't vote", className: 'border border-amber-700/60 text-amber-300' },
  pending: { label: 'Not yet', className: 'border border-slate-600 text-slate-400' },
};

/** The DRep's last 25 governance actions and how, or whether, they voted. */
export function RecentVotes({ drepId, initial = 25 }: { drepId: string; /** Rows shown before "Show all". */ initial?: number }) {
  const [votes, setVotes] = useState<RecentVote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/dreps/${drepId}/votes`)
      .then(async (r) => {
        const body = (await r.json()) as { votes?: RecentVote[]; error?: string };
        if (!r.ok) throw new Error(body.error ?? 'The voting record is unavailable right now.');
        if (live) setVotes(body.votes ?? []);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'The voting record is unavailable right now.'));
    return () => {
      live = false;
    };
  }, [drepId]);

  if (error) return <p className="text-sm text-rose-300">{error}</p>;
  if (!votes)
    return (
      <p className="flex items-center gap-2 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading recent votes…
      </p>
    );
  if (votes.length === 0) return <p className="text-sm text-slate-400">No governance actions to show yet.</p>;

  const closed = votes.filter((v) => v.vote !== 'pending');
  const voted = closed.filter((v) => v.vote !== 'missed').length;
  const shown = all ? votes : votes.slice(0, initial);
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400">
        Voted on {voted} of the last {closed.length} closed actions. Which way they vote is shown, never scored.
      </p>
      <ul className="divide-y divide-slate-800 border-y border-slate-800">
        {shown.map((v) => (
          <li key={v.proposal_id} className="flex items-start gap-3 py-2 text-sm">
            <span className={`mt-0.5 w-[5.5rem] flex-shrink-0 rounded px-2 py-0.5 text-center text-xs font-semibold ${CHIP[v.vote].className}`}>{CHIP[v.vote].label}</span>
            <span className="min-w-0 flex-1">
              {v.url ? (
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-slate-100 hover:text-white hover:underline">
                  {v.title}
                  <ExternalLink className="ml-1 inline h-3 w-3 text-slate-500" aria-hidden />
                </a>
              ) : (
                <span className="line-clamp-2 text-slate-100">{v.title}</span>
              )}
              <span className="block text-xs text-slate-500">
                {v.action_type.replace(/([a-z])([A-Z])/g, '$1 $2')} · epoch {v.epoch}
                {v.voted_at && ` · voted ${format(new Date(v.voted_at), 'd MMM yyyy')}`}
              </span>
            </span>
            {v.rationale_url && (
              <a
                href={v.rationale_url.replace(/^ipfs:\/\//, 'https://ipfs.io/ipfs/')}
                target="_blank"
                rel="noopener noreferrer nofollow"
                title="Their rationale"
                className="mt-0.5 flex-shrink-0 text-violet-300 hover:text-violet-200"
              >
                <FileText className="h-4 w-4" aria-label="Rationale" />
              </a>
            )}
          </li>
        ))}
      </ul>
      {!all && votes.length > initial && (
        <button type="button" onClick={() => setAll(true)} className="text-sm text-violet-300 hover:text-violet-200">
          Show all {votes.length}
        </button>
      )}
    </div>
  );
}
