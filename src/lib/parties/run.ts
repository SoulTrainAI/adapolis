/**
 * Places every DRep in a party from their votes and saves the evidence.
 */

import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { paramDirections } from '@/lib/match/profiles';
import { placeDrep } from './infer';
import type { PartyProposal, ProposalTag } from './platforms';

const PAGE = 1000;
const ID_CHUNK = 40;

type Vote = { drep_id: string; proposal_id: string; vote: 'yes' | 'no' | 'abstain' };

async function partyProposals(): Promise<Map<string, PartyProposal>> {
  const [tags, forks, directions] = await Promise.all([
    supabaseAdmin.from('proposal_tags').select('proposal_id, founding_entity, purpose, withdrawal_ada, accountability'),
    supabaseAdmin.from('proposals').select('proposal_id').eq('action_type', 'HardForkInitiation'),
    paramDirections(),
  ]);
  if (tags.error) throw new Error(`Couldn't read proposal_tags (${tags.error.message}). Run supabase/migrations/028_parties.sql in Supabase.`);
  const out = new Map<string, PartyProposal>();
  for (const t of (tags.data ?? []) as ProposalTag[]) {
    out.set(t.proposal_id, { proposal_id: t.proposal_id, action_type: 'TreasuryWithdrawals', tag: { ...t, withdrawal_ada: t.withdrawal_ada === null ? null : Number(t.withdrawal_ada) }, small_pools: null });
  }
  for (const f of forks.data ?? []) out.set(f.proposal_id, { proposal_id: f.proposal_id, action_type: 'HardForkInitiation', tag: null, small_pools: null });
  for (const [id, d] of Array.from(directions)) {
    const dir = d.pool_decentralization;
    if (dir) out.set(id, { proposal_id: id, action_type: 'ParameterChange', tag: null, small_pools: dir });
  }
  return out;
}

async function votesOn(ids: string[]): Promise<Vote[]> {
  const out: Vote[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseAdmin.from('votes').select('drep_id, proposal_id, vote').in('proposal_id', chunk)
        .order('vote_id').range(from, from + PAGE - 1);
      if (error) throw new Error(`Couldn't read votes for party placement: ${error.message}`);
      out.push(...((data ?? []) as Vote[]));
      if (!data || data.length < PAGE) break;
    }
  }
  return out;
}

export async function runParties(): Promise<{ proposals: number; dreps: number; by_party: Record<string, number> }> {
  const proposals = await partyProposals();
  const votes = await votesOn(Array.from(proposals.keys()));
  const byDrep = new Map<string, Vote[]>();
  for (const v of votes) {
    const list = byDrep.get(v.drep_id) ?? [];
    list.push(v);
    byDrep.set(v.drep_id, list);
  }
  const now = new Date().toISOString();
  const rows = Array.from(byDrep, ([drep_id, list]) => ({ drep_id, ...placeDrep(list, proposals), computed_at: now }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabaseAdmin.from('drep_parties').upsert(rows.slice(i, i + 500));
    if (error) throw new Error(`Couldn't save party placements: ${error.message}`);
  }
  const by_party: Record<string, number> = {};
  for (const r of rows) by_party[r.party] = (by_party[r.party] ?? 0) + 1;
  console.log(JSON.stringify({ event: 'parties_computed', proposals: proposals.size, dreps: rows.length, by_party }));
  return { proposals: proposals.size, dreps: rows.length, by_party };
}
