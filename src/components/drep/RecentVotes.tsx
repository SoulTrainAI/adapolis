'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ChevronDown, ChevronUp, ExternalLink, Loader2 } from 'lucide-react';
import { RationaleReader } from './RationaleReader';
import { QualityBadge } from './QualityBadge';
import { isSubstantive } from '@/lib/rationale/bands';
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
  const [reading, setReading] = useState<string | null>(null);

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
  const cast = votes.filter((v) => v.vote !== 'missed' && v.vote !== 'pending');
  const explained = cast.filter((v) => v.rationale_url).length;
  const substantive = cast.filter((v) => isSubstantive(v.rationale_quality?.status)).length;
  const hasQuality = cast.some((v) => v.rationale_quality);
  const shown = all ? votes : votes.slice(0, initial);
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400">
        Voted on {voted} of the last {closed.length} closed actions. Which way they vote is shown, never scored.
        {cast.length > 0 && (
          <>
            {' '}
            Explained {explained} of {cast.length} votes{hasQuality && <>, {substantive} with a Substantive or Detailed rationale</>}.
          </>
        )}
      </p>
      <ul className="divide-y divide-slate-800 border-y border-slate-800">
        {shown.map((v) => (
          <li key={v.proposal_id} className="py-2 text-sm">
            <div className="flex items-start gap-3">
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
            {v.rationale_quality && <QualityBadge quality={v.rationale_quality} className="mt-0.5 flex-shrink-0" />}
            {v.rationale_url && (
              <button
                type="button"
                onClick={() => setReading(reading === v.proposal_id ? null : v.proposal_id)}
                aria-expanded={reading === v.proposal_id}
                className="mt-0.5 inline-flex flex-shrink-0 items-center gap-1 text-xs font-semibold text-violet-300 hover:text-violet-200"
              >
                Rationale {reading === v.proposal_id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            )}
            </div>
            {reading === v.proposal_id && (
              <div className="mt-2 sm:pl-[6.25rem]">
                <RationaleReader drepId={drepId} proposalId={v.proposal_id} />
              </div>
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
