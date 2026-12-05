import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentStakeAddress } from '@/lib/auth/current';
import { MintError, recordSubmitted } from '@/lib/mint/build';

export const dynamic = 'force-dynamic';

const Body = z.object({ mint_id: z.number().int().positive(), tx_hash: z.string().regex(/^[0-9a-f]{64}$/i) });

/** POST /api/mint/submitted { mint_id, tx_hash } → records that the player's wallet submitted the mint. */
export async function POST(request: Request) {
  const stake = currentStakeAddress();
  if (!stake) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Expected { mint_id, tx_hash }.' }, { status: 400 });
  try {
    await recordSubmitted(parsed.data.mint_id, parsed.data.tx_hash.toLowerCase(), stake);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof MintError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
