import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentStakeAddress } from '@/lib/auth/current';
import { signedInJson } from '@/lib/govlins/api';
import { SaveSchema } from '@/lib/govlins/save';
import { acceptSave } from '@/lib/govlins/server';
import { deps } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** GET → the signed-in wallet's Govlins save, or null if it has none yet. */
export async function GET() {
  const me = currentStakeAddress();
  if (!me) return NextResponse.json({ signed_in: false, save: null });
  try {
    const w = await deps.store.wallet(me);
    return NextResponse.json({ signed_in: true, save: w?.save ?? null }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'govlins_save_load_failed', error: message }));
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

/** PUT { save }: the first save is kept as it is; after that only the party and gear holders change here. */
export async function PUT(request: Request) {
  return signedInJson(request, z.object({ save: SaveSchema }), 'govlins_save_store_failed', async (stake, body) => ({ save: await acceptSave(deps, stake, body.save) }));
}
