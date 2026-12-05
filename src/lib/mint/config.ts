/**
 * Testnet minting (Preprod), Jason 2026-12-04: a sandbox where any signed-in
 * player can mint test copies of any DRep card, plus real season claims once a
 * season ends. Mainnet stays a hard checkpoint (CLAUDE.md): this module refuses
 * any network but Preprod.
 *
 * One policy key (Railway: MINT_POLICY_SKEY) signs every testnet collection. Each
 * collection's policy also carries a time lock, so it closes for good:
 *   sandbox → end of 2027; a season → the moment its claim window closes.
 */

import { bech32 } from 'bech32';
import { ForgeScript, MeshWallet, deserializeAddress, resolveNativeScriptHash, resolveSlotNo, type NativeScript } from '@meshsdk/core';
import { ADAPOLIS_WALLET } from '@/lib/site/social';

export const MINT_NETWORK = 'preprod' as const;
export const KOIOS_PREPROD = 'https://preprod.koios.rest/api/v1';
export const EXPLORER_TX = 'https://preprod.cardanoscan.io/transaction/';
export const SANDBOX_CLOSES = Date.parse('2028-01-01T00:00:00Z');
/** Test copies one account may mint in the sandbox. */
export const SANDBOX_LIMIT = 10;
/** A built transaction is valid for this long; an unsubmitted reservation lapses with it. */
export const TX_TTL_MS = 15 * 60_000;
export const ROYALTY_RATE = '0.05';

export type Collection = { id: string; label: string; closes_at: number; prefix: string };

export const SANDBOX: Collection = { id: 'sandbox', label: 'ADApolis Testnet Sandbox', closes_at: SANDBOX_CLOSES, prefix: 'ADPTEST' };

export function seasonCollection(season: number, label: string, closesAt: number): Collection {
  return { id: `season-${season}`, label: `ADApolis ${label} (testnet)`, closes_at: closesAt, prefix: `ADPS${season}` };
}

/** Asset name for a serial: ADPTEST000123 (sandbox), ADPS1-00042 (Season 1). Always under 32 bytes. */
export function assetName(c: Collection, serial: number): string {
  return c.id === 'sandbox' ? `${c.prefix}${String(serial).padStart(6, '0')}` : `${c.prefix}-${String(serial).padStart(5, '0')}`;
}

/** The policy key as pasted, forgiving quotes, spaces and a copied "MINT_POLICY_SKEY=" prefix. */
function rawKey(): string {
  return (process.env.MINT_POLICY_SKEY ?? '').trim().replace(/^MINT_POLICY_SKEY\s*=\s*/i, '').replace(/^["']|["']$/g, '').replace(/\s+/g, '').toLowerCase();
}

export function mintConfigured(): boolean {
  return /^(5820)?[0-9a-f]{64}$/.test(rawKey());
}

/** Why minting is off, without revealing the key: for the admin page. */
export function mintKeyProblem(): string | null {
  if (process.env.MINT_POLICY_SKEY === undefined) return 'MINT_POLICY_SKEY is not set on this deployment (if you just added it in Railway, check the change was deployed).';
  const k = rawKey();
  if (!k) return 'MINT_POLICY_SKEY is set but empty.';
  if (!/^[0-9a-f]+$/.test(k)) return `MINT_POLICY_SKEY has characters other than hex (0-9, a-f); it is ${k.length} characters long.`;
  if (!/^(5820)?[0-9a-f]{64}$/.test(k)) return `MINT_POLICY_SKEY should be 64 hex characters (or 68 starting 5820); it is ${k.length}.`;
  return null;
}

let wallet: MeshWallet | null = null;

/** The policy key as a Mesh wallet (enterprise-style testnet address that pays for the royalty setup). */
export async function policyWallet(): Promise<MeshWallet> {
  if (wallet) return wallet;
  const raw = rawKey();
  if (!mintConfigured()) {
    throw new Error('Testnet minting is off: MINT_POLICY_SKEY is not set. Add the testnet policy key (64 hex characters, optionally prefixed 5820) to Railway, then redeploy.');
  }
  const w = new MeshWallet({ networkId: 0, key: { type: 'cli', payment: raw.startsWith('5820') ? raw : `5820${raw}` } });
  await w.init();
  wallet = w;
  return w;
}

export async function policyKeyHash(): Promise<string> {
  return deserializeAddress(await (await policyWallet()).getChangeAddress()).pubKeyHash;
}

export async function policyFor(c: Collection): Promise<{ script: NativeScript; cbor: string; id: string; closes_slot: number }> {
  const keyHash = await policyKeyHash();
  const closes_slot = Number(resolveSlotNo(MINT_NETWORK, c.closes_at));
  const script: NativeScript = { type: 'all', scripts: [{ type: 'sig', keyHash }, { type: 'before', slot: String(closes_slot) }] };
  return { script, cbor: ForgeScript.fromNativeScript(script), id: resolveNativeScriptHash(script), closes_slot };
}

export function slotAt(ms: number): number {
  return Number(resolveSlotNo(MINT_NETWORK, ms));
}

/**
 * The ADApolis wallet's testnet twin: same payment and stake keys, testnet header.
 * Royalties on testnet go here, so they show up under the same keys Jason holds.
 */
export function houseTestnetAddress(): string {
  const { words } = bech32.decode(ADAPOLIS_WALLET, 200);
  const bytes = bech32.fromWords(words);
  bytes[0] = (bytes[0] & 0xf0) | 0x00;
  return bech32.encode('addr_test', bech32.toWords(bytes), 200);
}
