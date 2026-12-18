/** Supabase storage for the server-enforced Govlins rules. Server-only. */

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getCards } from '@/lib/cards/data';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { getBosses } from './boss-data';
import { heldAssets } from './held';
import { SaveSchema, EMPTY_SAVE } from './save';
import type { Deps, RunRow, Store, Verified } from './server';
import type { Chronicle } from './snapshot';

const MIGRATION = 'Run supabase/migrations/034_govlins_saves.sql and 035_govlins_chronicles.sql in the Supabase SQL editor.';

function fail(what: string, message: string): never {
  const missing = /does not exist|schema cache|could not find/i.test(message);
  throw new Error(`Couldn't ${what}: ${message}. ${missing ? MIGRATION : 'Check Supabase status.'}`);
}

const VerifiedSchema = z.record(z.string(), z.object({ xp: z.number(), hits: z.array(z.string()) }));
const ChronicleRow = z.object({
  policy_id: z.string(), asset_name: z.string(), network: z.string(), drep_id: z.string(), xp: z.number(), path: z.string().nullable(),
  hits: z.array(z.string()), quests: z.number(), bound: z.boolean(), history: z.array(z.object({ at: z.string(), kind: z.enum(['bind', 'quest', 'boss', 'path']), xp: z.number().optional(), note: z.string().optional() })),
});

export const supabaseStore: Store = {
  async wallet(stake) {
    const { data, error } = await supabaseAdmin.from('govlins_saves').select('save, verified').eq('stake_address', stake).maybeSingle();
    if (error) fail('load the Govlins save', error.message);
    if (!data) return null;
    const row = data as { save: unknown; verified: unknown };
    const save = SaveSchema.safeParse(row.save);
    const verified = VerifiedSchema.safeParse(row.verified ?? {});
    return { save: save.success ? save.data : EMPTY_SAVE, verified: verified.success ? (verified.data as Verified) : {} };
  },
  async saveWallet(stake, w) {
    const { error } = await supabaseAdmin
      .from('govlins_saves')
      .upsert({ stake_address: stake, save: w.save, verified: w.verified, updated_at: new Date().toISOString() }, { onConflict: 'stake_address' });
    if (error) fail('store the Govlins save', error.message);
  },
  async chronicles(assets) {
    if (!assets.length) return [];
    const { data, error } = await supabaseAdmin.from('govlins_chronicles').select('policy_id, asset_name, network, drep_id, xp, path, hits, quests, bound, history').in('asset_name', Array.from(new Set(assets.map((a) => a.asset_name))));
    if (error) fail('load card stories', error.message);
    const want = new Set(assets.map((a) => `${a.policy_id}|${a.asset_name}`));
    return (data ?? []).flatMap((r) => {
      const p = ChronicleRow.safeParse(r);
      return p.success && want.has(`${p.data.policy_id}|${p.data.asset_name}`) ? [p.data as Chronicle] : [];
    });
  },
  async saveChronicle(c) {
    const { error } = await supabaseAdmin.from('govlins_chronicles').upsert({ ...c, updated_at: new Date().toISOString() }, { onConflict: 'policy_id,asset_name' });
    if (error) fail('store a card story', error.message);
  },
  async createRun(r) {
    const { error } = await supabaseAdmin.from('govlins_runs').insert(r);
    if (error) fail('start the quest', error.message);
  },
  async run(id) {
    const { data, error } = await supabaseAdmin.from('govlins_runs').select('id, stake_address, quest, seed, snapshot, status, created_at').eq('id', id).maybeSingle();
    if (error) fail('load the quest', error.message);
    return (data as RunRow | null) ?? null;
  },
  async voidRuns(stake, id) {
    let q = supabaseAdmin.from('govlins_runs').update({ status: 'void' }).eq('stake_address', stake).eq('status', 'open');
    if (id) q = q.eq('id', id);
    const { error } = await q;
    if (error) fail('close old quests', error.message);
  },
  async claimRun(id, result) {
    const { data, error } = await supabaseAdmin.from('govlins_runs').update({ status: 'settled', result, settled_at: new Date().toISOString() }).eq('id', id).eq('status', 'open').select('id');
    if (error) fail('count the quest', error.message);
    return (data ?? []).length === 1;
  },
};

export const deps: Deps = {
  store: supabaseStore,
  cards: async () => new Map((await getCards()).cards.map((c) => [c.drep_id, c])),
  held: heldAssets,
  bosses: getBosses,
  now: () => new Date(),
  newId: () => randomUUID(),
};

/** Public: every card copy of a DRep that has a story. */
export async function chroniclesForDrep(drepId: string): Promise<Chronicle[]> {
  const { data, error } = await supabaseAdmin.from('govlins_chronicles').select('policy_id, asset_name, network, drep_id, xp, path, hits, quests, bound, history').eq('drep_id', drepId).order('xp', { ascending: false }).limit(200);
  if (error) fail('load card stories', error.message);
  return (data ?? []).flatMap((r) => {
    const p = ChronicleRow.safeParse(r);
    return p.success ? [p.data as Chronicle] : [];
  });
}
