import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { currentDrep } from '@/lib/auth/current-drep';
import { currentAdmin } from '@/lib/admin/auth';
import { HOUSE_CLAIMANT } from '@/lib/season/claims';
import { BuildRequest, MintError, buildMint } from '@/lib/mint/build';
import { mintConfigured } from '@/lib/mint/config';

export const dynamic = 'force-dynamic';

/**
 * POST /api/mint/build → a Preprod mint transaction co-signed by the policy key,
 * for the player's wallet to sign and submit. Body: { kind: 'sandbox' | 'claim',
 * drep_id, season_number?, claimant_type?, address, utxos }.
 */
export async function POST(request: Request) {
  const stake = currentStakeAddress();
  if (!stake) return NextResponse.json({ error: 'Sign in with your wallet first: mints count against your account.' }, { status: 401 });
  if (!mintConfigured()) return NextResponse.json({ error: 'Testnet minting is switched off right now.' }, { status: 503 });
  const parsed = BuildRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Bad request.' }, { status: 400 });
  const claimants = [stake, currentDrep(), currentAdmin() ? HOUSE_CLAIMANT : null].filter((c): c is string => !!c);
  try {
    return NextResponse.json(await buildMint(parsed.data, stake, claimants));
  } catch (error) {
    if (error instanceof MintError) return NextResponse.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'mint_build_failed', error: message }));
    return NextResponse.json({ error: `Couldn't build the mint: ${message}. Try again in a minute.` }, { status: 500 });
  }
}
