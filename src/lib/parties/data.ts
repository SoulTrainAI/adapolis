/**
 * Reads party placements and declarations. A DRep's party is what they
 * declared, if they did; otherwise the party their votes place them in.
 */

import { z } from 'zod';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { AFFILIATIONS, type Affiliation } from './platforms';
import type { Scores } from './infer';

export const AffiliationSchema = z.enum(AFFILIATIONS as [Affiliation, ...Affiliation[]]);

export interface DrepParty {
  /** What counts: declared if set, else inferred; null if neither exists yet */
  party: Affiliation | null;
  declared: Affiliation | null;
  declared_at: string | null;
  inferred: Affiliation | null;
  scores: Scores | null;
  scorable: number;
  computed_at: string | null;
}

const parseAff = (v: unknown): Affiliation | null => {
  const r = AffiliationSchema.safeParse(v);
  return r.success ? r.data : null;
};

export async function getDrepParty(drepId: string): Promise<DrepParty> {
  const [inf, dec] = await Promise.all([
    supabaseAdmin.from('drep_parties').select('party, scores, scorable, computed_at').eq('drep_id', drepId).maybeSingle(),
    supabaseAdmin.from('drep_party_declarations').select('party, declared_at').eq('drep_id', drepId).maybeSingle(),
  ]);
  const inferred = parseAff(inf.data?.party);
  const declared = parseAff(dec.data?.party);
  return {
    party: declared ?? inferred,
    declared,
    declared_at: (dec.data?.declared_at as string | undefined) ?? null,
    inferred,
    scores: (inf.data?.scores as Scores | undefined) ?? null,
    scorable: (inf.data?.scorable as number | undefined) ?? 0,
    computed_at: (inf.data?.computed_at as string | undefined) ?? null,
  };
}

let rosterCache: { at: number; value: Map<string, { party: Affiliation; declared: boolean }> } | null = null;
const ROSTER_TTL_MS = 5 * 60_000;

/** Every DRep's per-party agreement scores, for card art (one paged read). */
export async function getPartyScores(): Promise<Map<string, Scores>> {
  const out = new Map<string, Scores>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin.from('drep_parties').select('drep_id, scores').order('drep_id').range(from, from + 999);
    if (error) throw new Error(`Couldn't read party scores: ${error.message}. Run supabase/migrations/028_parties.sql.`);
    for (const r of data ?? []) if (r.scores) out.set(r.drep_id as string, r.scores as Scores);
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Cached for a few minutes, for card lists. */
export async function getPartyRosterCached(): Promise<Map<string, { party: Affiliation; declared: boolean }>> {
  if (rosterCache && Date.now() - rosterCache.at < ROSTER_TTL_MS) return rosterCache.value;
  const value = await getPartyRoster();
  rosterCache = { at: Date.now(), value };
  return value;
}

/** drep_id → effective party, for cards and the parties page. Empty if the tables don't exist yet. */
export async function getPartyRoster(): Promise<Map<string, { party: Affiliation; declared: boolean }>> {
  const out = new Map<string, { party: Affiliation; declared: boolean }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin.from('drep_parties').select('drep_id, party').order('drep_id').range(from, from + 999);
    if (error) return out;
    for (const r of data ?? []) {
      const p = parseAff(r.party);
      if (p) out.set(r.drep_id as string, { party: p, declared: false });
    }
    if (!data || data.length < 1000) break;
  }
  const { data: decs } = await supabaseAdmin.from('drep_party_declarations').select('drep_id, party');
  for (const r of decs ?? []) {
    const p = parseAff(r.party);
    if (p) out.set(r.drep_id as string, { party: p, declared: true });
  }
  return out;
}

export async function declareParty(drepId: string, party: Affiliation | null): Promise<void> {
  const q = party
    ? supabaseAdmin.from('drep_party_declarations').upsert({ drep_id: drepId, party, declared_at: new Date().toISOString() })
    : supabaseAdmin.from('drep_party_declarations').delete().eq('drep_id', drepId);
  const { error } = await q;
  if (error) throw new Error(`Couldn't save your party: ${error.message}`);
  rosterCache = null;
}
