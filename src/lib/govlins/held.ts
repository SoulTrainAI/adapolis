/**
 * Which DReps' ADApolis cards a wallet holds right now. Server-only.
 *
 * Read from the chain, then matched against ADApolis's own mint records, so only
 * cards ADApolis minted count: a look-alike token with the same name doesn't.
 * Each network's cards are read from that network: testnet cards from the
 * testnet twin of the player's stake address (same keys), mainnet cards from
 * the address itself. Mainnet has no cards until mainnet minting is approved;
 * once its policies are recorded in mint_policies, they count with no change here.
 */

import { bech32 } from 'bech32';
import { z } from 'zod';
import { koiosFetch } from '@/lib/koios/client';
import { KOIOS_PREPROD } from '@/lib/mint/config';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import type { HeldAsset } from './server';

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

/** Card copies among `assets`, according to `minted` (policy|asset name → DRep). */
export function heldCopies(assets: Array<{ policy_id: string; asset_name: string | null; quantity: string }>, minted: Map<string, string>): Array<{ policy_id: string; asset_name: string; drep_id: string }> {
  return assets.flatMap((a) => {
    if (!a.asset_name || !/^[1-9]\d*$/.test(a.quantity)) return [];
    const name = hexToText(a.asset_name);
    const drep = minted.get(`${a.policy_id}|${name}`);
    return drep ? [{ policy_id: a.policy_id, asset_name: name, drep_id: drep }] : [];
  });
}

/** DReps whose cards appear among `assets`. */
export function matchHeld(assets: Array<{ policy_id: string; asset_name: string | null; quantity: string }>, minted: Map<string, string>): string[] {
  return Array.from(new Set(heldCopies(assets, minted).map((c) => c.drep_id))).sort();
}

type Asset = z.infer<typeof AccountAssetsSchema>[number];

async function assetsOn(network: string, stakeAddress: string): Promise<Asset[]> {
  let raw: unknown;
  if (network === 'mainnet') raw = await koiosFetch<unknown>('/account_assets', { method: 'POST', body: { _stake_addresses: [stakeAddress] } });
  else {
    const res = await fetch(`${KOIOS_PREPROD}/account_assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _stake_addresses: [testnetStake(stakeAddress)] }),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Koios preprod /account_assets returned HTTP ${res.status}. Check https://preprod.koios.rest status and try again.`);
    raw = await res.json();
  }
  const parsed = AccountAssetsSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Unexpected Koios /account_assets shape on ${network}: ${parsed.error.message}`);
  return parsed.data;
}

async function load(stakeAddress: string): Promise<HeldAsset[]> {
  const { data: policies, error } = await supabaseAdmin.from('mint_policies').select('network, policy_id');
  if (error) throw new Error(`Couldn't load ADApolis card policies: ${error.message}. Check Supabase and the mint_policies table.`);
  const byNetwork = new Map<string, Set<string>>();
  for (const p of (policies ?? []) as Array<{ network: string; policy_id: string }>) byNetwork.set(p.network, (byNetwork.get(p.network) ?? new Set()).add(p.policy_id));

  const held: HeldAsset[] = [];
  for (const [network, ours] of Array.from(byNetwork)) {
    const assets = (await assetsOn(network, stakeAddress)).filter((a) => ours.has(a.policy_id));
    if (!assets.length) continue;
    const names = Array.from(new Set(assets.flatMap((a) => (a.asset_name ? [hexToText(a.asset_name)] : []))));
    const { data: rows, error: mintError } = await supabaseAdmin
      .from('mints')
      .select('policy_id, asset_name, drep_id')
      .eq('network', network)
      .in('status', ['submitted', 'confirmed'])
      .in('asset_name', names);
    if (mintError) throw new Error(`Couldn't match cards to DReps: ${mintError.message}. Check Supabase and the mints table.`);
    const minted = new Map((rows ?? []).map((r: { policy_id: string; asset_name: string; drep_id: string }) => [`${r.policy_id}|${r.asset_name}`, r.drep_id]));
    for (const a of heldCopies(assets, minted)) held.push({ network, ...a });
  }
  return held;
}

const cache = new Map<string, { at: number; assets: HeldAsset[] }>();

/** Every ADApolis card copy the wallet holds. Cached a few minutes per wallet. */
export async function heldAssets(stakeAddress: string): Promise<HeldAsset[]> {
  const hit = cache.get(stakeAddress);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.assets;
  const assets = await load(stakeAddress);
  if (cache.size > 5000) cache.clear();
  cache.set(stakeAddress, { at: Date.now(), assets });
  return assets;
}

export async function heldDreps(stakeAddress: string): Promise<string[]> {
  return Array.from(new Set((await heldAssets(stakeAddress)).map((a) => a.drep_id))).sort();
}
