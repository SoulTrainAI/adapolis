'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import type { Rationale } from '@/lib/rationale/load';
import { rationaleHref } from '@/lib/rationale/href';
import { QualityAssessment } from './QualityBadge';

/** A DRep's vote rationale as readable sections, loaded on demand (the same text as /rationale). */
export function RationaleReader({ drepId, proposalId }: { drepId: string; proposalId: string }) {
  const [r, setR] = useState<Rationale | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/rationale?drep=${encodeURIComponent(drepId)}&proposal=${encodeURIComponent(proposalId)}`)
      .then(async (res) => {
        const body = (await res.json()) as { rationale?: Rationale | null; error?: string };
        if (!res.ok) throw new Error(body.error ?? 'Could not load this rationale.');
        if (live) setR(body.rationale ?? null);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'Could not load this rationale.'));
    return () => {
      live = false;
    };
  }, [drepId, proposalId]);

  if (error) return <p className="text-sm text-rose-300">{error}</p>;
  if (r === undefined)
    return (
      <p className="flex items-center gap-2 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading their rationale…
      </p>
    );
  if (r === null) return <p className="text-sm text-slate-400">No rationale was published with this vote.</p>;
  return (
    <div className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/60 p-4">
      {r.hash_matches === false && (
        <p role="note" className="rounded border border-amber-500/50 bg-amber-500/10 px-2 py-1 text-xs text-amber-100">
          This document doesn&apos;t match the fingerprint recorded on-chain, so it may have changed after the vote.
        </p>
      )}
      {!r.readable ? (
        <p className="text-sm text-slate-300">The rationale couldn&apos;t be loaded right now (it may be on a slow IPFS host). Try again in a few minutes.</p>
      ) : r.sections.length === 0 ? (
        <p className="text-sm text-slate-400">The rationale document has no readable text.</p>
      ) : (
        <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
          {r.sections.map((s) => (
            <section key={s.heading} className="space-y-1">
              <h4 className="text-sm font-semibold text-slate-100">{s.heading}</h4>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">{s.text}</p>
            </section>
          ))}
        </div>
      )}
      {r.quality && <QualityAssessment quality={r.quality} />}
      <Link href={rationaleHref(drepId, proposalId)} className="inline-block text-xs text-violet-300 hover:text-violet-200">
        Open as a page →
      </Link>
    </div>
  );
}
