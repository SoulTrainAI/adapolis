import { NextResponse } from 'next/server';
import { loadRationale } from '@/lib/rationale/load';

export const dynamic = 'force-dynamic';

const DREP = /^drep1[02-9ac-hj-np-z]{20,100}$/;
const ACTION = /^gov_action1[02-9ac-hj-np-z]{20,100}$/;

/** GET ?drep=…&proposal=…: a DRep's vote rationale as readable sections (the same data as /rationale). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const drep = url.searchParams.get('drep') ?? '';
  const proposal = url.searchParams.get('proposal') ?? '';
  if (!DREP.test(drep) || !ACTION.test(proposal)) return NextResponse.json({ error: 'Expected drep=drep1… and proposal=gov_action1….' }, { status: 400 });
  try {
    const rationale = await loadRationale(drep, proposal);
    return NextResponse.json({ rationale }, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'rationale_api_failed', drep, proposal, error: error instanceof Error ? error.message : String(error) }));
    return NextResponse.json({ error: "Couldn't load this rationale right now; Koios may be busy. Try again in a minute." }, { status: 502 });
  }
}
