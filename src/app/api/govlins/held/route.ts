import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { heldAssets } from '@/lib/govlins/held';
import { stateFor } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';
import type { Chronicle } from '@/lib/govlins/snapshot';

export const dynamic = 'force-dynamic';

/** GET → the DReps whose ADApolis cards the signed-in wallet holds (they join free), with each copy's story. */
export async function GET() {
  const me = currentStakeAddress();
  if (!me) return NextResponse.json({ signed_in: false, drep_ids: [], chronicles: [] });
  try {
    const assets = await heldAssets(me);
    const drep_ids = Array.from(new Set(assets.map((a) => a.drep_id))).sort();
    let chronicles: Chronicle[] = [];
    try {
      chronicles = (await stateFor(deps, me)).chronicles;
    } catch (error) {
      // Stories need migration 035; holding a card still makes its DRep free without it.
      console.error(JSON.stringify({ event: 'govlins_chronicles_unavailable', error: error instanceof Error ? error.message : String(error) }));
    }
    return NextResponse.json({ signed_in: true, drep_ids, chronicles }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'govlins_held_failed', error: message }));
    return NextResponse.json({ signed_in: true, drep_ids: [], chronicles: [], error: `Couldn't check your cards: ${message}` }, { status: 503 });
  }
}
