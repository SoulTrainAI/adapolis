/**
 * Reads stored rationale quality for the scoring and display code. Server only.
 *
 * Returns null until migration 033 is applied and the first scoring run has
 * finished, so points keep using the previous rule instead of dropping every
 * rationale to zero in between.
 */

import { loadAll } from '@/lib/scoring/govscore-v1';
import type { QualityFlag, RationaleStatus } from './bands';

export interface StoredQuality {
  rationale_hash: string;
  status: RationaleStatus;
  score: number | null;
  words: number;
  raw_words: number;
  flags: QualityFlag[];
}

export type QualityMap = Map<string, StoredQuality>;

const key = (drepId: string, proposalId: string) => `${drepId}|${proposalId}`;

/**
 * The scoring run hands its results straight to readers in this process, so
 * season points, cards and GovScore don't each re-read the table every hour.
 * Older than this and it's read from the database again (e.g. after a redeploy).
 */
const MEMORY_TTL_MS = 7 * 60 * 60 * 1000;
let memory: { map: QualityMap; at: number } | null = null;

export function rememberRationaleQuality(rows: Array<StoredQuality & { drep_id: string; proposal_id: string }>): void {
  if (rows.length === 0) return;
  memory = { map: new Map(rows.map((r) => [key(r.drep_id, r.proposal_id), r])), at: Date.now() };
}

export async function loadRationaleQuality(): Promise<QualityMap | null> {
  if (memory && Date.now() - memory.at < MEMORY_TTL_MS) return memory.map;
  let rows: Array<StoredQuality & { drep_id: string; proposal_id: string }>;
  try {
    rows = await loadAll('vote_rationale_quality', 'drep_id, proposal_id, rationale_hash, status, score, words, raw_words, flags');
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: 'rationale_quality_unavailable',
        error: error instanceof Error ? error.message : String(error),
        hint: 'Apply supabase/migrations/033_rationale_quality.sql; points use the original-rationale rule until then.',
      })
    );
    return null;
  }
  if (rows.length === 0) return null;
  rememberRationaleQuality(rows.map((r) => ({ ...r, flags: r.flags ?? [] })));
  return memory!.map;
}

/**
 * The quality of a vote's current rationale. 'pending' when the vote has a
 * rationale that hasn't been scored yet (or was replaced since); null without one.
 */
export function qualityOf(map: QualityMap, drepId: string, proposalId: string, rationaleHash: string | null): StoredQuality | null {
  if (!rationaleHash) return null;
  const q = map.get(key(drepId, proposalId));
  if (!q || q.rationale_hash.toLowerCase() !== rationaleHash.toLowerCase()) {
    return { rationale_hash: rationaleHash, status: 'pending', score: null, words: 0, raw_words: 0, flags: [] };
  }
  return q;
}

/** The status to put on a SeasonVote: undefined when quality isn't available at all (points fall back to the original rule). */
export function statusFor(map: QualityMap | null, drepId: string, proposalId: string, rationaleHash: string | null): RationaleStatus | null | undefined {
  if (!map) return undefined;
  return qualityOf(map, drepId, proposalId, rationaleHash)?.status ?? null;
}
