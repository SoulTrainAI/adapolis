import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentDrep } from '@/lib/auth/current-drep';
import { isSameOriginJson } from '@/lib/auth/same-origin';
import { getCardDetail } from '@/lib/cards/data';
import { attestCardArt, withdrawCardArt } from '@/lib/art/card-art';

export const dynamic = 'force-dynamic';

const Body = z.object({ image: z.string().max(500), attest: z.literal(true) });

/**
 * PUT { image, attest: true } → the signed-in DRep attests this exact picture is their own IP,
 * so it can go on their cards. It must be the picture their card shows now (save it first).
 */
export async function PUT(request: Request) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Send JSON from adapolis.net.' }, { status: 403 });
  const drepId = currentDrep();
  if (!drepId) return NextResponse.json({ error: 'Sign with your DRep key first.' }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Expected { image, attest: true }.' }, { status: 400 });
  const current = (await getCardDetail(drepId))?.summary.image ?? null;
  if (!current || current !== parsed.data.image.trim()) {
    return NextResponse.json({ error: 'Save your card with this picture first, then confirm it is yours.' }, { status: 409 });
  }
  try {
    await attestCardArt(drepId, current);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
  console.log(JSON.stringify({ event: 'card_art_attested', drep_id: drepId }));
  return NextResponse.json({ saved: true });
}

/** DELETE → back to generated art on the DRep's cards. The attestation stays on record. */
export async function DELETE(request: Request) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Send JSON from adapolis.net.' }, { status: 403 });
  const drepId = currentDrep();
  if (!drepId) return NextResponse.json({ error: 'Sign with your DRep key first.' }, { status: 401 });
  try {
    await withdrawCardArt(drepId);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
  console.log(JSON.stringify({ event: 'card_art_withdrawn', drep_id: drepId }));
  return NextResponse.json({ saved: true });
}
