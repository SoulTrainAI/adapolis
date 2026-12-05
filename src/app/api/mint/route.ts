import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { mintsFor, settleMints } from '@/lib/mint/build';
import { EXPLORER_TX, MINT_NETWORK, SANDBOX_LIMIT, mintConfigured } from '@/lib/mint/config';

export const dynamic = 'force-dynamic';

/** GET /api/mint → testnet minting status and the signed-in player's mints (settled against Preprod first). */
export async function GET() {
  const stake = currentStakeAddress();
  const base = { configured: mintConfigured(), network: MINT_NETWORK, sandbox_limit: SANDBOX_LIMIT, explorer_tx: EXPLORER_TX };
  if (!stake || !base.configured) return NextResponse.json({ ...base, signed_in: Boolean(stake), mints: [] });
  try {
    await settleMints(stake).catch((e: Error) => console.error(JSON.stringify({ event: 'mint_settle_failed', error: e.message })));
    const mints = await mintsFor(stake);
    return NextResponse.json({ ...base, signed_in: true, mints, sandbox_used: mints.filter((m) => m.collection === 'sandbox').length });
  } catch (error) {
    return NextResponse.json({ ...base, signed_in: true, mints: [], error: error instanceof Error ? error.message : String(error) });
  }
}
