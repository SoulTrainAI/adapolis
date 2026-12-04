import { createHash } from 'node:crypto';
import { getCards } from '@/lib/cards/data';
import { getDrepParty } from '@/lib/parties/data';
import { artInputFor } from '@/lib/art/inputs';
import { makeDrepArt, viewerUrl } from '@/lib/art/drep-art';
import { renderArtPng } from '@/lib/art/render';
import { artTraits } from '@/lib/art/traits';

export const dynamic = 'force-dynamic';

/**
 * GET /api/cards/<drep id>/art → the DRep's generated Tessera art as a PNG (?px=300..1200, default 900).
 * ?format=json returns the traits and the recipe instead. Same stats in, same art out, so the
 * ETag is a hash of the inputs and an unchanged card is never redrawn.
 */
export async function GET(request: Request, { params }: { params: { drepId: string } }) {
  if (!/^drep1[02-9ac-hj-np-z]{20,100}$/.test(params.drepId)) return new Response('Expected a DRep ID (drep1…).', { status: 400 });
  const url = new URL(request.url);
  const px = Math.max(300, Math.min(1200, Number(url.searchParams.get('px')) || 900));
  const [cards, party] = await Promise.all([getCards(), getDrepParty(params.drepId).catch(() => null)]);
  const card = cards.cards.find((c) => c.drep_id === params.drepId);
  if (!card) return new Response('No card for that DRep.', { status: 404 });
  const input = artInputFor(card, party?.scores ?? null);
  const etag = `"${createHash('sha256').update(JSON.stringify({ input, px, v: 1 })).digest('base64url').slice(0, 27)}"`;
  const cache = { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400', ETag: etag };
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: cache });
  try {
    const art = makeDrepArt(input);
    if (url.searchParams.get('format') === 'json') return Response.json({ drep_id: card.drep_id, season: input.season, nft_traits: artTraits({ card_art: null, party: card.party }, art), tessera_recipe: art.recipe, viewer_url: viewerUrl(art.recipe) }, { headers: cache });
    return new Response(new Uint8Array(renderArtPng(art, px)), { headers: { ...cache, 'Content-Type': 'image/png' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'drep_art_failed', drep_id: params.drepId, error: message }));
    return new Response(`Couldn't draw this DRep's art: ${message}`, { status: 500 });
  }
}
