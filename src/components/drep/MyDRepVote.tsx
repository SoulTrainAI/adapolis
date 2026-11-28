'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { useMyDRep } from '@/components/auth/MyDRepBadge';
import type { RecentVote } from '@/lib/drep/recent-votes';
import { RationaleReader } from './RationaleReader';

// One request per page for every action card, not one each.
const loaded = new Map<string, Promise<Map<string, RecentVote>>>();
function openVotes(drepId: string): Promise<Map<string, RecentVote>> {
  let p = loaded.get(drepId);
  if (!p) {
    p = fetch(`/api/dreps/${drepId}/votes?open=1`)
      .then((r) => (r.ok ? (r.json() as Promise<{ votes: RecentVote[] }>) : { votes: [] }))
      .then((b) => new Map(b.votes.map((v) => [v.proposal_id, v])))
      .catch(() => new Map<string, RecentVote>());
    loaded.set(drepId, p);
  }
  return p;
}

const SPECIAL: Record<string, string> = {
  drep_always_abstain: 'You delegate to Always Abstain, so your ADA abstains on every action.',
  drep_always_no_confidence: 'You delegate to Always No Confidence, so your ADA counts as no confidence.',
};

/** "Your DRep voted …" on a Hot Takes action, for a signed-in wallet that delegates. */
export function MyDRepVote({ proposalId }: { proposalId: string }) {
  const drepId = useMyDRep();
  const [vote, setVote] = useState<RecentVote | null | undefined>(undefined);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    if (!drepId?.startsWith('drep1')) return;
    let live = true;
    openVotes(drepId).then((m) => live && setVote(m.get(proposalId) ?? null));
    return () => {
      live = false;
    };
  }, [drepId, proposalId]);

  if (!drepId) return null;
  const box = 'rounded-xl border border-sky-800/70 bg-sky-950/40 p-3 text-sm';
  if (SPECIAL[drepId]) return <div className={box}><span className="text-sky-100">{SPECIAL[drepId]}</span></div>;
  if (vote === undefined) return null;

  const choice = vote && (vote.vote === 'yes' || vote.vote === 'no' || vote.vote === 'abstain') ? vote.vote : null;
  const text = choice === 'yes' ? 'voted Yes' : choice === 'no' ? 'voted No' : choice === 'abstain' ? 'abstained' : 'has not voted yet';
  const color = choice === 'yes' ? 'text-emerald-300' : choice === 'no' ? 'text-red-300' : choice === 'abstain' ? 'text-slate-200' : 'text-amber-300';
  return (
    <div className={`${box} space-y-2`}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <BadgeCheck className="h-4 w-4 text-sky-300" aria-hidden />
        <span className="text-sky-100">Your DRep</span>
        <span className={`font-semibold ${color}`}>{text}</span>
        {choice && !vote?.rationale_url && <span className="text-xs text-slate-400">· no rationale posted</span>}
        {choice && vote?.rationale_url && (
          <button type="button" onClick={() => setReading((v) => !v)} aria-expanded={reading} className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 hover:text-violet-200">
            Their rationale {reading ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </p>
      {reading && <RationaleReader drepId={drepId} proposalId={proposalId} />}
    </div>
  );
}
