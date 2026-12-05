import { NextResponse } from 'next/server';
import { KoiosProvider } from '@meshsdk/core';
import { currentAdmin } from '@/lib/admin/auth';
import { logAction } from '@/lib/admin/actions';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { MintError, setupRoyalty } from '@/lib/mint/build';
import { KOIOS_PREPROD, SANDBOX, houseTestnetAddress, mintConfigured, mintKeyProblem, policyFor, policyWallet } from '@/lib/mint/config';

export const dynamic = 'force-dynamic';

/** GET → the testnet policy wallet, its balance, and each collection's policy and royalty status. */
export async function GET() {
  if (!currentAdmin()) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
  if (!mintConfigured()) return NextResponse.json({ configured: false, problem: mintKeyProblem() });
  try {
    const address = await (await policyWallet()).getChangeAddress();
    const utxos = await new KoiosProvider(KOIOS_PREPROD).fetchAddressUTxOs(address).catch(() => []);
    const lovelace = utxos.reduce((s, u) => s + Number(u.output.amount.find((a) => a.unit === 'lovelace')?.quantity ?? 0), 0);
    const { data: policies } = await supabaseAdmin.from('mint_policies').select('collection, policy_id, closes_at, royalty_tx_hash').eq('network', 'preprod');
    const sandbox = await policyFor(SANDBOX);
    const { data: counts } = await supabaseAdmin.from('mints').select('collection, status').eq('network', 'preprod');
    return NextResponse.json({
      configured: true,
      policy_address: address,
      tada: lovelace / 1e6,
      royalty_address: houseTestnetAddress(),
      sandbox_policy_id: sandbox.id,
      policies: policies ?? [],
      minted: (counts ?? []).filter((c) => c.status === 'confirmed').length,
      pending: (counts ?? []).filter((c) => c.status === 'submitted').length,
    });
  } catch (error) {
    return NextResponse.json({ configured: true, error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

/** POST { action: 'royalty' } → mints the sandbox collection's CIP-27 royalty token (once). */
export async function POST(request: Request) {
  const admin = currentAdmin();
  if (!admin) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (body.action !== 'royalty') return NextResponse.json({ error: "Expected { action: 'royalty' }." }, { status: 400 });
  try {
    const out = await setupRoyalty(SANDBOX);
    await logAction(admin, 'mint_royalty', SANDBOX.id, out).catch(() => undefined);
    return NextResponse.json(out);
  } catch (error) {
    const status = error instanceof MintError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status });
  }
}
