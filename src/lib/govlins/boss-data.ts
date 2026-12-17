/**
 * Live governance actions as Govlins bosses, from the same synced tables as the
 * rest of the site. Server-only. Only how each DRep voted (that they did, early
 * or not, rationale quality) leaves here, never which way (Cardinal Rule).
 */

import { untitledAction } from '@/lib/governance/untitled';
import { fetchCurrentEpoch } from '@/lib/koios';
import { blockTimeToEpoch } from '@/lib/koios/drep-registrations';
import { loadRationaleQuality, statusFor } from '@/lib/rationale/scores';
import type { RationaleStatus } from '@/lib/rationale/bands';
import { proposalWindow } from '@/lib/scoring/govscore-v1';
import { POINT_RULES, rationalePoints } from '@/lib/season/points';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { beastFor } from './beasts';
import type { Boss, BossPayload, BossVote } from './boss';

const DB_PAGE_SIZE = 1000;
const CACHE_TTL_MS = 15 * 60 * 1000;
/** Closed actions stay on the board about ten days, so a beaten boss's chest can still be opened. */
const KEEP_EPOCHS = 2;

export interface ProposalRow {
  proposal_id: string;
  title: string | null;
  action_type: string;
  proposed_epoch: number | null;
  status: string;
  ratified_epoch: number | null;
  expired_epoch: number | null;
  voting_ends_epoch: number | null;
}

export interface VoteRow {
  drep_id: string;
  proposal_id: string;
  epoch: number;
  rationale_url: string | null;
  rationale_hash: string | null;
  rationale_quality: RationaleStatus | null | undefined;
}

export function buildBosses(currentEpoch: number, proposals: ProposalRow[], votes: VoteRow[]): Boss[] {
  const byAction = new Map<string, Record<string, BossVote>>();
  const windows = new Map(proposals.map((p) => [p.proposal_id, { ...proposalWindow({ ...p, proposed_epoch: p.proposed_epoch ?? currentEpoch }), expiration: p.voting_ends_epoch }]));
  for (const v of votes) {
    const w = windows.get(v.proposal_id);
    if (!w) continue;
    const last = w.end ?? w.expiration;
    const list = byAction.get(v.proposal_id) ?? {};
    list[v.drep_id] = {
      early: last !== null && v.epoch <= w.start + Math.floor((last - w.start) / 2),
      // Before quality scores exist, a rationale earns the season's fallback points.
      quality: v.rationale_quality === undefined ? (v.rationale_url ? POINT_RULES.freshRationale : 0) : rationalePoints(v, false),
    };
    byAction.set(v.proposal_id, list);
  }
  const closing = (p: ProposalRow) => (p.status === 'active' ? p.voting_ends_epoch ?? Infinity : windows.get(p.proposal_id)!.end ?? p.voting_ends_epoch ?? 0);
  return proposals
    .map((p): { boss: Boss; end: number } => {
      const open = p.status === 'active' && (p.voting_ends_epoch === null || p.voting_ends_epoch >= currentEpoch);
      return {
        boss: {
          proposal_id: p.proposal_id,
          title: p.title ?? untitledAction(p.action_type),
          action_type: p.action_type,
          beast: beastFor(p.action_type),
          ends_epoch: p.voting_ends_epoch,
          open,
          votes: byAction.get(p.proposal_id) ?? {},
        },
        end: closing(p),
      };
    })
    .filter((b) => b.boss.open || b.end >= currentEpoch - KEEP_EPOCHS)
    .sort((a, b) => Number(b.boss.open) - Number(a.boss.open) || (a.boss.open ? a.end - b.end : b.end - a.end))
    .map((b) => b.boss);
}

async function load(): Promise<BossPayload> {
  const currentEpoch = await fetchCurrentEpoch();
  const { data, error } = await supabaseAdmin
    .from('proposals')
    .select('proposal_id, title, action_type, proposed_epoch, status, ratified_epoch, expired_epoch, voting_ends_epoch')
    .or(`status.eq.active,voting_ends_epoch.gte.${currentEpoch - KEEP_EPOCHS}`);
  if (error) throw new Error(`Couldn't load governance actions for Govlins: ${error.message}. Check Supabase status and the proposals table.`);
  const proposals = (data ?? []) as ProposalRow[];
  if (!proposals.length) return { current_epoch: currentEpoch, bosses: [] };

  const quality = await loadRationaleQuality();
  const ids = proposals.map((p) => p.proposal_id);
  const votes: VoteRow[] = [];
  for (let from = 0; ; from += DB_PAGE_SIZE) {
    const { data: rows, error: voteError } = await supabaseAdmin
      .from('votes')
      .select('drep_id, proposal_id, block_time, rationale_url, rationale_hash')
      .in('proposal_id', ids)
      .order('vote_id')
      .range(from, from + DB_PAGE_SIZE - 1);
    if (voteError) throw new Error(`Couldn't load votes for Govlins: ${voteError.message}. Check Supabase status and the votes table.`);
    const page = (rows ?? []) as Array<{ drep_id: string; proposal_id: string; block_time: string; rationale_url: string | null; rationale_hash: string | null }>;
    for (const v of page)
      votes.push({
        ...v,
        epoch: blockTimeToEpoch(Math.floor(new Date(v.block_time).getTime() / 1000)),
        rationale_quality: statusFor(quality, v.drep_id, v.proposal_id, v.rationale_hash),
      });
    if (page.length < DB_PAGE_SIZE) break;
  }
  return { current_epoch: currentEpoch, bosses: buildBosses(currentEpoch, proposals, votes) };
}

let cache: { data: BossPayload; at: number } | null = null;
let inflight: Promise<BossPayload> | null = null;

export async function getBosses(): Promise<BossPayload> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data;
  if (!inflight)
    inflight = load()
      .then((data) => {
        cache = { data, at: Date.now() };
        return data;
      })
      .finally(() => {
        inflight = null;
      });
  return inflight;
}
