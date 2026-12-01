import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentDrep } from '@/lib/auth/current-drep';
import { isSameOriginJson } from '@/lib/auth/same-origin';
import { AffiliationSchema, declareParty, getDrepParty } from '@/lib/parties/data';

export const dynamic = 'force-dynamic';

const DREP = /^drep1[02-9ac-hj-np-z]{20,100}$/;

export async function GET(_request: Request, { params }: { params: { drepId: string } }) {
  if (!DREP.test(params.drepId)) return NextResponse.json({ error: 'Expected a DRep ID (drep1…).' }, { status: 400 });
  const party = await getDrepParty(params.drepId).catch(() => null);
  return NextResponse.json({ party, is_this_drep: currentDrep() === params.drepId }, { headers: { 'Cache-Control': 'private, max-age=60' } });
}

const Body = z.object({ party: AffiliationSchema.nullable() });

/** { party } from the DRep themselves (DRep-key session); null goes back to the vote-based placement. */
export async function PUT(request: Request, { params }: { params: { drepId: string } }) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Send JSON from adapolis.net.' }, { status: 403 });
  if (!DREP.test(params.drepId)) return NextResponse.json({ error: 'Expected a DRep ID (drep1…).' }, { status: 400 });
  if (currentDrep() !== params.drepId) {
    return NextResponse.json({ error: 'Only this DRep can declare their party. Sign in with your DRep key on the Claim Profile page.' }, { status: 403 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Expected { party }: one of the five parties, "independent", or null.' }, { status: 400 });
  try {
    await declareParty(params.drepId, parsed.data.party);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
  console.log(JSON.stringify({ event: 'party_declared', drep_id: params.drepId, party: parsed.data.party }));
  return NextResponse.json({ ok: true });
}
