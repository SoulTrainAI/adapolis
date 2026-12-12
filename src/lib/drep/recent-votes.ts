/**
 * A DRep's recent voting record: the latest governance actions they could vote
 * on, with how they voted, or that they didn't. Shown on profiles and in the
 * Match-maker. Display only: which way a DRep votes never feeds a score.
 */

import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { fetchCurrentEpoch } from '@/lib/koios';
import { blockTimeToEpoch, fetchDRepPeriods, type RegistrationPeriod } from '@/lib/koios/drep-registrations';
import { proposalWindow } from '@/lib/scoring/govscore-v1';
import { untitledAction } from '@/lib/governance/untitled';
import type { VoteQualityView } from '@/lib/rationale/bands';

export type VoteOutcome = 'yes' | 'no' | 'abstain' | 'missed' | 'pending';

export interface RecentVote {
  proposal_id: string;
  title: string;
  action_type: string;
  /** Epoch the action was proposed. */
  epoch: number;
  vote: VoteOutcome;
  /** ISO time of the vote, if they voted. */
  voted_at: string | null;
  rationale_url: string | null;
  /** Quality of the rationale; null without one, or before quality scores exist. */
  rationale_quality: VoteQualityView | null;
  /** GovTool page for the action. */
  url: string | null;
  /** Still open for voting. */
  open: boolean;
}

export interface ProposalRow {
  proposal_id: string;
  tx_hash: string | null;
  cert_index: number | null;
  title: string | null;
  action_type: string;
  proposed_epoch: number;
  status: string;
  ratified_epoch: number | null;
  expired_epoch: number | null;
  voting_ends_epoch: number | null;
}

export interface VoteRow {
  proposal_id: string;
  vote: string;
  block_time: string;
  rationale_url: string | null;
  rationale_hash?: string | null;
}

export interface QualityRow extends VoteQualityView {
  proposal_id: string;
  rationale_hash: string;
}

const LIMIT = 25;

function plain(text: string | null, actionType: string): string {
  return (text ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`#>]+/g, '').replace(/\s+/g, ' ').trim() || untitledAction(actionType);
}

/** Pure: the latest `limit` actions the DRep could vote on, newest first. */
export function recentVotes(
  proposals: ProposalRow[],
  votes: VoteRow[],
  periods: RegistrationPeriod[],
  currentEpoch: number,
  limit = LIMIT,
  quality: QualityRow[] = []
): RecentVote[] {
  const byProposal = new Map(votes.map((v) => [v.proposal_id, v]));
  const qualityBy = new Map(quality.map((q) => [q.proposal_id, q]));
  const qualityOf = (v: VoteRow | undefined): VoteQualityView | null => {
    if (!v?.rationale_url || quality.length === 0) return null;
    const q = qualityBy.get(v.proposal_id);
    // A rationale that was replaced since the last scoring run reads as "Checking" until it's rescored.
    if (!q || !v.rationale_hash || q.rationale_hash.toLowerCase() !== v.rationale_hash.toLowerCase()) {
      return { status: 'pending', score: null, words: 0, raw_words: 0, flags: [] };
    }
    return { status: q.status, score: q.score, words: q.words, raw_words: q.raw_words, flags: q.flags ?? [] };
  };
  const rows: Array<RecentVote & { sort: number }> = [];
  for (const p of proposals) {
    const w = proposalWindow(p);
    const v = byProposal.get(p.proposal_id);
    const end = w.end ?? currentEpoch;
    const registered = periods.some((r) => r.from <= end && (r.to === null || r.to >= w.start));
    if (!v && !registered) continue;
    const choice = v?.vote.toLowerCase();
    const vote: VoteOutcome = choice === 'yes' || choice === 'no' || choice === 'abstain' ? choice : w.end === null ? 'pending' : 'missed';
    if (v && vote !== choice) continue;
    rows.push({
      proposal_id: p.proposal_id,
      title: plain(p.title, p.action_type),
      action_type: p.action_type,
      epoch: p.proposed_epoch,
      vote,
      voted_at: v?.block_time ?? null,
      rationale_url: v?.rationale_url ?? null,
      rationale_quality: qualityOf(v),
      open: w.end === null,
      url: p.tx_hash ? `https://gov.tools/governance_actions/${p.tx_hash}#${p.cert_index ?? 0}` : null,
      // Votes by when they were cast; actions not voted on by when they closed (or now, if open).
      sort: v ? blockTimeToEpoch(Math.floor(new Date(v.block_time).getTime() / 1000)) + 0.5 : end,
    });
  }
  return rows
    .sort((a, b) => b.sort - a.sort || b.epoch - a.epoch)
    .slice(0, limit)
    .map((r) => {
      const { sort, ...row } = r;
      void sort;
      return row;
    });
}

const cache = new Map<string, { at: number; value: RecentVote[] }>();
const TTL_MS = 10 * 60 * 1000;

/** Newest first; `limit` defaults to the last 25 (pass Infinity for the whole record). */
export async function getRecentVotes(drepId: string, limit = LIMIT): Promise<RecentVote[]> {
  const hit = cache.get(drepId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value.slice(0, limit);
  const [currentEpoch, periods, proposals, votes, quality] = await Promise.all([
    fetchCurrentEpoch(),
    fetchDRepPeriods(drepId),
    supabaseAdmin
      .from('proposals')
      .select('proposal_id, tx_hash, cert_index, title, action_type, proposed_epoch, status, ratified_epoch, expired_epoch, voting_ends_epoch'),
    supabaseAdmin.from('votes').select('proposal_id, vote, block_time, rationale_url, rationale_hash').eq('drep_id', drepId),
    // Optional: before migration 033 the table doesn't exist and votes simply show no quality badge.
    supabaseAdmin.from('vote_rationale_quality').select('proposal_id, rationale_hash, status, score, words, raw_words, flags').eq('drep_id', drepId),
  ]);
  if (proposals.error || votes.error) {
    throw new Error(`Failed to load the voting record for ${drepId}: ${(proposals.error ?? votes.error)?.message}. Check SUPABASE_SERVICE_ROLE_KEY and table grants.`);
  }
  const value = recentVotes(
    (proposals.data ?? []) as ProposalRow[],
    (votes.data ?? []) as VoteRow[],
    periods,
    currentEpoch,
    Infinity,
    quality.error ? [] : ((quality.data ?? []) as QualityRow[])
  );
  cache.set(drepId, { at: Date.now(), value });
  return value.slice(0, limit);
}
