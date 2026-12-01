'use client';

import Link from 'next/link';
import { closestParty } from '@/lib/parties/infer';
import { partyInfo } from '@/lib/parties/platforms';
import type { Answers } from '@/lib/match/score';
import { PartyBadge } from './DrepParty';

/** The platform closest to the visitor's quiz answers. Information only. */
export function PartyFit({ answers }: { answers: Answers }) {
  const mapped: Record<string, { value: number; weight: number }> = {};
  for (const [topic, a] of Object.entries(answers.topics)) {
    if (a.agree > 0 && a.importance > 0) mapped[topic] = { value: (Math.min(10, Math.max(1, a.agree)) - 1) / 9, weight: a.importance };
  }
  if (Object.keys(mapped).length === 0) return null;
  const ranked = closestParty(mapped);
  const [best, second] = ranked;
  if (!best || best.fit <= 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-sm">
      <span className="text-slate-300">Your answers are closest to</span>
      <PartyBadge party={best.id} size="sm" />
      <span className="text-slate-400">
        {Math.round(best.fit * 100)}% fit{second ? `, then ${partyInfo(second.id)?.short} (${Math.round(second.fit * 100)}%)` : ''}.
      </span>
      <Link href="/parties" className="text-violet-300 hover:text-violet-200">See the parties and their DReps →</Link>
    </div>
  );
}
