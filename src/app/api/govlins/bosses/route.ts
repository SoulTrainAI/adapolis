import { NextResponse } from 'next/server';
import { getBosses } from '@/lib/govlins/boss-data';

export const dynamic = 'force-dynamic';

/** GET /api/govlins/bosses → this season's governance actions as bosses, with which DReps have voted (never how). */
export async function GET() {
  try {
    return NextResponse.json(await getBosses(), { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'govlins_bosses_failed', error: message }));
    return NextResponse.json({ error: `Couldn't load the bosses: ${message}. Try again in a minute.` }, { status: 503 });
  }
}
