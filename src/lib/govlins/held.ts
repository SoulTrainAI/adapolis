/**
 * Which DReps' ADApolis cards a wallet holds right now. Server-only.
 *
 * Read from the chain, then matched against ADApolis's own mint records, so only
 * cards ADApolis minted count: a look-alike token with the same name doesn't.
 * Cards are testnet-only until mainnet minting is approved, so for now this
 * reads the testnet twin of the player's stake address (same keys).
 */

import { bech32 } from 'bech32';
import { z } from 'zod';
import { KOIOS_PREPROD, MINT_NETWORK } from '@/lib/mint/config';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';

const CACHE_TTL_MS = 5 * 60 * 1000;

const AccountAssetsSchema = z.array(z.object({ policy_id: z.string(), asset_name: z.string().nullable(), quantity: z.string() }));

/** stake1… → stake_test1… with the same key hash. Already-testnet addresses pass through. */
export function testnetStake(stakeAddress: string): string {
  const { prefix, words } = bech32.decode(stakeAddress, 200);
  if (prefix === 'stake_test') return stakeAddress;
  const bytes = bech32.fromWords(words);
  bytes[0] = bytes[0] & 0xf0;
  return bech32.encode('stake_test', bech32.toWords(bytes), 200);
}

const hexToText = (hex: string) => Buffer.from(hex, 'hex').toString('utf8');

/** DReps whose cards appear among `assets`, according to `minted` (policy|asset name → DRep). */
export function matchHeld(assets: Array<{ policy_id: string; asset_name: string | null; quantity: string }>, minted: Map<string, string>): string[] {
  const out = new Set<string>();
  for (const a of assets) {
    if (!a.asset_name || !/^[1-9]\d*$/.test(a.quantity)) continue;
    const drep = minted.get(`${a.policy_id}|${hexToText(a.asset_name)}`);
    if (drep) out.add(drep);
  }
  return Array.from(out).sort();
}

async function load(stakeAddress: string): Promise<string[]> {
  const { data: policies, error } = await supabaseAdmin.from('mint_policies').select('policy_id').eq('network', MINT_NETWORK);
  if (error) throw new Error(`Couldn't load ADApolis card policies: ${error.message}. Check Supabase and the mint_policies table.`);
  const ours = new Set((policies ?? []).map((p: { policy_id: string }) => p.policy_id));
  if (!ours.size) return [];

  const res = await fetch(`${KOIOS_PREPROD}/account_assets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ _stake_addresses: [testnetStake(stakeAddress)] }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Koios preprod /account_assets returned HTTP ${res.status}. Check https://preprod.koios.rest status and try again.`);
  const parsed = AccountAssetsSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error(`Unexpected Koios /account_assets shape: ${parsed.error.message}`);
  const assets = parsed.data.filter((a) => ours.has(a.policy_id));
  if (!assets.length) return [];

  const names = Array.from(new Set(assets.flatMap((a) => (a.asset_name ? [hexToText(a.asset_name)] : []))));
  const { data: rows, error: mintError } = await supabaseAdmin
    .from('mints')
    .select('policy_id, asset_name, drep_id')
    .eq('network', MINT_NETWORK)
    .in('status', ['submitted', 'confirmed'])
    .in('asset_name', names);
  if (mintError) throw new Error(`Couldn't match cards to DReps: ${mintError.message}. Check Supabase and the mints table.`);
  const minted = new Map((rows ?? []).map((r: { policy_id: string; asset_name: string; drep_id: string }) => [`${r.policy_id}|${r.asset_name}`, r.drep_id]));
  return matchHeld(assets, minted);
}

const cache = new Map<string, { at: number; dreps: string[] }>();

export async function heldDreps(stakeAddress: string): Promise<string[]> {
  const hit = cache.get(stakeAddress);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.dreps;
  const dreps = await load(stakeAddress);
  if (cache.size > 5000) cache.clear();
  cache.set(stakeAddress, { at: Date.now(), dreps });
  return dreps;
}
