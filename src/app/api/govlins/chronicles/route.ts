import { NextResponse } from 'next/server';
import { chroniclesForDrep } from '@/lib/govlins/store-supabase';

export const dynamic = 'force-dynamic';

/** GET ?drep=… → every card copy of that DRep with a Govlins story. Public, so buyers can check a card. */
export async function GET(request: Request) {
  const drep = new URL(request.url).searchParams.get('drep');
  if (!drep || drep.length > 80) return NextResponse.json({ error: 'Add ?drep= with a DRep ID.' }, { status: 400 });
  try {
    return NextResponse.json({ chronicles: await chroniclesForDrep(drep) }, { headers: { 'Cache-Control': 'public, max-age=60' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'govlins_chronicles_failed', error: message }));
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
