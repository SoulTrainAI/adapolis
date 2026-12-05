/**
 * Builds, co-signs and tracks testnet (Preprod) mints.
 *
 * The player's wallet supplies its UTxOs and change address; the server builds
 * the transaction (one NFT to the player, their own fee and minimum ADA), signs
 * it with the policy key and hands it back. The player signs and submits from
 * their wallet. The server never sees a player key and never pays a fee.
 * A serial is reserved per build, so a player can't collect co-signed
 * transactions past their limit; an unsubmitted one lapses with its deadline.
 */

import { z } from 'zod';
import { KoiosProvider, MeshTxBuilder, stringToHex, type UTxO } from '@meshsdk/core';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { getCardDetail } from '@/lib/cards/data';
import { seasonLabel } from '@/lib/season/points';
import { windowFromClose } from '@/lib/season/mint-window';
import {
  KOIOS_PREPROD,
  MINT_NETWORK,
  ROYALTY_RATE,
  SANDBOX,
  SANDBOX_LIMIT,
  TX_TTL_MS,
  assetName,
  houseTestnetAddress,
  policyFor,
  policyKeyHash,
  policyWallet,
  seasonCollection,
  slotAt,
  type Collection,
} from './config';
import { cip25, cip27 } from './metadata';

const SITE = 'https://adapolis.net';
// Counts towards limits: submitted or confirmed, or built and still within its deadline.
const ACTIVE = 'status.in.(submitted,confirmed),and(status.eq.built,expires_at.gt."NOW")';

export const UtxoSchema = z.object({
  input: z.object({ txHash: z.string().regex(/^[0-9a-f]{64}$/i), outputIndex: z.number().int().min(0) }),
  output: z.object({
    address: z.string().min(10),
    amount: z.array(z.object({ unit: z.string().min(1), quantity: z.string().regex(/^\d+$/) })).min(1),
  }).passthrough(),
});

export const BuildRequest = z.object({
  kind: z.enum(['sandbox', 'claim']),
  drep_id: z.string().regex(/^drep1[02-9ac-hj-np-z]{20,100}$/),
  season_number: z.number().int().min(0).optional(),
  claimant_type: z.enum(['drep', 'team', 'delegator', 'house']).optional(),
  address: z.string().regex(/^addr_test1[02-9ac-hj-np-z]{50,120}$/, 'Expected a testnet address (addr_test1…). Switch your wallet to Preprod.'),
  utxos: z.array(UtxoSchema).min(1, 'Your Preprod wallet is empty. Get free test ADA from the Cardano faucet, then try again.').max(200),
});
export type BuildRequest = z.infer<typeof BuildRequest>;

export class MintError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const provider = () => new KoiosProvider(KOIOS_PREPROD);
const nowIso = () => new Date().toISOString();

async function activeCount(filter: Record<string, string | number>): Promise<number> {
  let q = supabaseAdmin.from('mints').select('id', { count: 'exact', head: true }).eq('network', MINT_NETWORK).or(ACTIVE.replace('NOW', nowIso()));
  for (const [k, v] of Object.entries(filter)) q = q.eq(k, v);
  const { count, error } = await q;
  if (error) throw new MintError(`Couldn't check your mints: ${error.message}. If the mints table is missing, run supabase/migrations/031_mints.sql.`, 500);
  return count ?? 0;
}

/** Reserves the next serial in a collection (retries on a race for the same serial). */
async function reserve(row: Record<string, unknown> & { collection: string }, c: Collection, policyId: string): Promise<{ id: number; serial: number; asset_name: string }> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: last } = await supabaseAdmin.from('mints').select('serial').eq('network', MINT_NETWORK).eq('collection', c.id).order('serial', { ascending: false }).limit(1);
    const serial = ((last?.[0]?.serial as number | undefined) ?? 0) + 1;
    const name = assetName(c, serial);
    const { data, error } = await supabaseAdmin
      .from('mints')
      .insert({ ...row, network: MINT_NETWORK, policy_id: policyId, serial, asset_name: name, expires_at: new Date(Date.now() + TX_TTL_MS).toISOString() })
      .select('id')
      .single();
    if (!error && data) return { id: Number(data.id), serial, asset_name: name };
    if (error && error.code !== '23505') throw new MintError(`Couldn't reserve a serial: ${error.message}. If the mints table is missing, run supabase/migrations/031_mints.sql.`, 500);
  }
  throw new MintError('Too many people minting at once. Try again in a few seconds.', 503);
}

type Plan = { collection: Collection; attributes: Record<string, string | number>; title: string; image: string; description: string; claim?: { season_number: number; claimant: string; claimant_type: string } };

async function sandboxPlan(req: BuildRequest, mintedBy: string): Promise<Plan> {
  if ((await activeCount({ minted_by: mintedBy, collection: SANDBOX.id })) >= SANDBOX_LIMIT) {
    throw new MintError(`You've minted the ${SANDBOX_LIMIT} test cards each account gets in the sandbox.`);
  }
  const detail = await getCardDetail(req.drep_id);
  if (!detail) throw new MintError('No card for that DRep.', 404);
  const name = detail.summary.name ?? `${req.drep_id.slice(0, 16)}…`;
  return {
    collection: SANDBOX,
    attributes: { ...detail.metadata, card_type: 'Test card', network: 'Preprod testnet' },
    title: `${name} · ADApolis Test Card`,
    image: `${SITE}/api/cards/${req.drep_id}/image`,
    description: 'Testnet sandbox card from adapolis.net. No value; not part of any season set.',
  };
}

async function claimPlan(req: BuildRequest, claimants: string[]): Promise<Plan> {
  if (req.season_number === undefined || !req.claimant_type) throw new MintError('Say which season and claim to mint.');
  const { data: rows, error } = await supabaseAdmin
    .from('season_claims')
    .select('claimant, claimant_type, copies, claim_closes_at')
    .eq('season_number', req.season_number)
    .eq('drep_id', req.drep_id)
    .eq('claimant_type', req.claimant_type)
    .in('claimant', claimants);
  if (error) throw new MintError(`Couldn't load your claim: ${error.message}`, 500);
  const claim = rows?.[0];
  if (!claim) throw new MintError('You have no claim on that card.', 403);
  const closes = claim.claim_closes_at ? new Date(claim.claim_closes_at as string) : null;
  if (!closes) throw new MintError('This claim has no mint window yet.');
  const { opens } = windowFromClose(closes);
  if (Date.now() < opens.getTime()) throw new MintError(`The mint window opens ${opens.toUTCString()}.`);
  if (Date.now() >= closes.getTime()) throw new MintError('The mint window for this season has closed.');
  const used = await activeCount({ season_number: req.season_number, drep_id: req.drep_id, claimant: claim.claimant as string, claimant_type: claim.claimant_type as string });
  if (used >= Number(claim.copies)) throw new MintError(`You've minted all ${claim.copies} of your copies of this card.`);

  const label = seasonLabel(req.season_number);
  const [{ data: champ }, { data: basic }] = await Promise.all([
    supabaseAdmin.from('season_champions').select('card, edition').eq('season_number', req.season_number).eq('drep_id', req.drep_id).maybeSingle(),
    supabaseAdmin.from('season_cards').select('card, all_star').eq('season_number', req.season_number).eq('drep_id', req.drep_id).maybeSingle(),
  ]);
  const card = (champ?.card ?? basic?.card ?? {}) as { name?: string | null; metadata?: Record<string, string | number> };
  const allStar = Boolean(champ) || Boolean(basic?.all_star);
  const name = card.name ?? `${req.drep_id.slice(0, 16)}…`;
  return {
    collection: seasonCollection(req.season_number, label, closes.getTime()),
    attributes: { ...(card.metadata ?? {}), card_type: allStar ? 'DRep All-Star' : 'Season Card', network: 'Preprod testnet' },
    title: `${name} · ADApolis ${label}`,
    image: `${SITE}/api/cards/${req.drep_id}/image`,
    description: `${label} ${allStar ? 'DRep All-Star' : 'Season Card'} from adapolis.net, minted on the Preprod testnet.`,
    claim: { season_number: req.season_number, claimant: claim.claimant as string, claimant_type: claim.claimant_type as string },
  };
}

/** Builds and co-signs one mint. Returns the transaction for the player's wallet to sign and submit. */
export async function buildMint(req: BuildRequest, mintedBy: string, claimants: string[]) {
  const plan = req.kind === 'sandbox' ? await sandboxPlan(req, mintedBy) : await claimPlan(req, claimants);
  const policy = await policyFor(plan.collection);
  if (Date.now() >= plan.collection.closes_at) throw new MintError('This collection has closed; its policy can never mint again.');
  await supabaseAdmin
    .from('mint_policies')
    .upsert({ network: MINT_NETWORK, collection: plan.collection.id, policy_id: policy.id, closes_at: new Date(plan.collection.closes_at).toISOString() }, { onConflict: 'network,collection', ignoreDuplicates: true });

  const reserved = await reserve(
    {
      collection: plan.collection.id,
      drep_id: req.drep_id,
      season_number: plan.claim?.season_number ?? null,
      claimant: plan.claim?.claimant ?? null,
      claimant_type: plan.claim?.claimant_type ?? null,
      minted_by: mintedBy,
      address: req.address,
    },
    plan.collection,
    policy.id
  );
  try {
    const title = `${plan.title} #${reserved.serial}`;
    const nameHex = stringToHex(reserved.asset_name);
    const deadline = Math.min(Date.now() + TX_TTL_MS, plan.collection.closes_at - 60_000);
    const tx = new MeshTxBuilder({ fetcher: provider() });
    tx.mint('1', policy.id, nameHex)
      .mintingScript(policy.cbor)
      .txOut(req.address, [{ unit: policy.id + nameHex, quantity: '1' }])
      .metadataValue(721, cip25({ policyId: policy.id, assetName: reserved.asset_name, name: title, image: plan.image, description: plan.description, attributes: plan.attributes }))
      .invalidHereafter(slotAt(deadline))
      .requiredSignerHash(await policyKeyHash())
      .changeAddress(req.address)
      .selectUtxosFrom(req.utxos as UTxO[]);
    const unsigned = await tx.complete();
    const cosigned = await (await policyWallet()).signTx(unsigned, true);
    return { mint_id: reserved.id, tx: cosigned, asset_name: reserved.asset_name, policy_id: policy.id, serial: reserved.serial, expires_at: new Date(deadline).toISOString() };
  } catch (error) {
    await supabaseAdmin.from('mints').update({ status: 'failed', updated_at: nowIso() }).eq('id', reserved.id);
    const message = error instanceof Error ? error.message : String(error);
    if (/insufficient|UTxO Balance|not enough/i.test(message)) throw new MintError('Not enough test ADA in this wallet. A mint needs about 2 tADA: get some free from the Cardano faucet and try again.');
    throw new MintError(`Couldn't build the mint: ${message}`, 500);
  }
}

/** The player's wallet submitted it: remember the hash so it counts and can be confirmed. */
export async function recordSubmitted(mintId: number, txHash: string, mintedBy: string) {
  const { data, error } = await supabaseAdmin
    .from('mints')
    .update({ status: 'submitted', tx_hash: txHash, updated_at: nowIso() })
    .eq('id', mintId)
    .eq('minted_by', mintedBy)
    .eq('status', 'built')
    .select('id')
    .maybeSingle();
  if (error) throw new MintError(`Couldn't record the mint: ${error.message}`, 500);
  if (!data) throw new MintError('That mint is unknown, not yours, or already recorded.', 404);
}

const TxStatus = z.array(z.object({ tx_hash: z.string(), num_confirmations: z.number().nullable() }));

/** Confirms submitted mints on Preprod and lapses stale ones. Runs on the cron and when a player opens /mint. */
export async function settleMints(mintedBy?: string): Promise<{ confirmed: number; expired: number }> {
  const now = nowIso();
  let lapse = supabaseAdmin.from('mints').update({ status: 'expired', updated_at: now }).eq('status', 'built').lt('expires_at', now);
  if (mintedBy) lapse = lapse.eq('minted_by', mintedBy);
  const { data: lapsed } = await lapse.select('id');
  let pending = supabaseAdmin.from('mints').select('id, tx_hash, expires_at, season_number, drep_id, claimant, claimant_type').eq('status', 'submitted').limit(200);
  if (mintedBy) pending = pending.eq('minted_by', mintedBy);
  const { data: rows } = await pending;
  if (!rows?.length) return { confirmed: 0, expired: lapsed?.length ?? 0 };
  const res = await fetch(`${KOIOS_PREPROD}/tx_status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ _tx_hashes: rows.map((r) => r.tx_hash) }),
  });
  if (!res.ok) throw new Error(`Koios Preprod tx_status: HTTP ${res.status}. Check https://preprod.koios.rest status; mints stay 'submitted' until it answers.`);
  const seen = new Map(TxStatus.parse(await res.json()).map((s) => [s.tx_hash, s.num_confirmations ?? 0]));
  let confirmed = 0;
  let expired = lapsed?.length ?? 0;
  for (const r of rows) {
    if ((seen.get(r.tx_hash as string) ?? 0) > 0) {
      await supabaseAdmin.from('mints').update({ status: 'confirmed', updated_at: now }).eq('id', r.id);
      confirmed++;
    } else if (Date.parse(r.expires_at as string) + 3_600_000 < Date.now()) {
      // Past its deadline by an hour and never seen on chain: it can no longer land.
      await supabaseAdmin.from('mints').update({ status: 'expired', updated_at: now }).eq('id', r.id);
      expired++;
    }
  }
  return { confirmed, expired };
}

/** The signed-in player's mints, newest first. */
export async function mintsFor(mintedBy: string) {
  const { data, error } = await supabaseAdmin
    .from('mints')
    .select('id, collection, asset_name, drep_id, season_number, status, tx_hash, created_at')
    .eq('minted_by', mintedBy)
    .in('status', ['built', 'submitted', 'confirmed'])
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new MintError(`Couldn't load your mints: ${error.message}`, 500);
  return data ?? [];
}

/**
 * Mints the CIP-27 royalty token for a collection (once), paid from the policy
 * key's own testnet address. Needs a few tADA there from the faucet.
 */
export async function setupRoyalty(c: Collection = SANDBOX): Promise<{ tx_hash: string; policy_id: string }> {
  const { data: existing } = await supabaseAdmin.from('mint_policies').select('royalty_tx_hash').eq('network', MINT_NETWORK).eq('collection', c.id).maybeSingle();
  if (existing?.royalty_tx_hash) throw new MintError(`The royalty is already set for ${c.label} (tx ${existing.royalty_tx_hash}).`);
  const wallet = await policyWallet();
  const policy = await policyFor(c);
  const address = await wallet.getChangeAddress();
  const utxos = await provider().fetchAddressUTxOs(address);
  if (!utxos.length) throw new MintError(`The policy address has no test ADA. Send about 5 tADA from the faucet to ${address}, wait a minute, and try again.`);
  const tx = new MeshTxBuilder({ fetcher: provider() });
  tx.mint('1', policy.id, '')
    .mintingScript(policy.cbor)
    .metadataValue(777, cip27(ROYALTY_RATE, houseTestnetAddress()))
    .invalidHereafter(slotAt(Math.min(Date.now() + TX_TTL_MS, c.closes_at - 60_000)))
    .requiredSignerHash(await policyKeyHash())
    .changeAddress(address)
    .selectUtxosFrom(utxos);
  const signed = await wallet.signTx(await tx.complete(), true);
  const hash = await provider().submitTx(signed);
  await supabaseAdmin
    .from('mint_policies')
    .upsert({ network: MINT_NETWORK, collection: c.id, policy_id: policy.id, closes_at: new Date(c.closes_at).toISOString(), royalty_tx_hash: hash }, { onConflict: 'network,collection' });
  return { tx_hash: hash, policy_id: policy.id };
}
