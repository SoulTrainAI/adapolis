import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { getDraftData } from '@/lib/season/fantasy';

export const dynamic = 'force-dynamic';

/** GET ?season=N → the draft for an open season (the earliest open one by default). */
export async function GET(request: Request) {
  const stakeAddress = currentStakeAddress();
  const raw = new URL(request.url).searchParams.get('season');
  const wanted = raw && /^\d{1,3}$/.test(raw) ? Number(raw) : undefined;
  try {
    const data = await getDraftData(stakeAddress, wanted);
    return NextResponse.json({ enabled: data !== null, signed_in: stakeAddress !== null, ...(data ?? {}) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'draft_data_failed', error: message }));
    return NextResponse.json(
      { error: `Couldn't load the draft: ${message}. Koios or Supabase may be unreachable; try again in a minute.` },
      { status: 503 }
    );
  }
}
