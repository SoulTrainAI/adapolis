import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { heldDreps } from '@/lib/govlins/held';

export const dynamic = 'force-dynamic';

/** GET → the DReps whose ADApolis cards the signed-in wallet holds. Govlins lets these join a party free. */
export async function GET() {
  const me = currentStakeAddress();
  if (!me) return NextResponse.json({ signed_in: false, drep_ids: [] });
  try {
    return NextResponse.json({ signed_in: true, drep_ids: await heldDreps(me) }, { headers: { 'Cache-Control': 'private, max-age=60' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'govlins_held_failed', error: message }));
    return NextResponse.json({ signed_in: true, drep_ids: [], error: `Couldn't check your cards: ${message}` }, { status: 503 });
  }
}
