import { NextResponse } from 'next/server';
import { getRecentVotes } from '@/lib/drep/recent-votes';

export const dynamic = 'force-dynamic';

const DREP = /^drep1[02-9ac-hj-np-z]{20,100}$/;

/** GET: the DRep's last 25 governance actions and how (or whether) they voted, or with ?open=1 every open one. Public chain data. */
export async function GET(request: Request, { params }: { params: { drepId: string } }) {
  if (!DREP.test(params.drepId)) return NextResponse.json({ error: 'Expected a DRep ID (drep1…).' }, { status: 400 });
  try {
    // ?open=1: only actions still open for voting (Hot Takes), however many there are.
    const open = new URL(request.url).searchParams.get('open') === '1';
    const votes = open
      ? (await getRecentVotes(params.drepId, Infinity)).filter((v) => v.open)
      : await getRecentVotes(params.drepId);
    return NextResponse.json({ votes }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'recent_votes_failed', drepId: params.drepId, error: error instanceof Error ? error.message : String(error) }));
    return NextResponse.json({ error: 'The voting record is unavailable right now. Try again in a minute.' }, { status: 502 });
  }
}
