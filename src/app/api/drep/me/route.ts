import { NextResponse } from 'next/server';
import { currentDrep } from '@/lib/auth/current-drep';
import { getOverride } from '@/lib/drep-profile/overrides';
import { getOnchainProfile } from '@/lib/cards/data';
import { ART_STATEMENT_V1, getCardArt } from '@/lib/art/card-art';

export const dynamic = 'force-dynamic';

/** GET → { drepId, override, onchain, cardArt, artStatement } for the signed-in DRep, or { drepId: null }. */
export async function GET() {
  const drepId = currentDrep();
  if (!drepId) return NextResponse.json({ drepId: null });
  const [override, onchain, art] = await Promise.all([getOverride(drepId), getOnchainProfile(drepId), getCardArt(true)]);
  return NextResponse.json({ drepId, override, onchain, cardArt: art.get(drepId) ?? null, artStatement: ART_STATEMENT_V1 });
}
