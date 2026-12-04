/**
 * Which DReps' own pictures may appear on their cards. A picture shows only if the
 * DRep attested that exact image is their own IP and ADApolis hasn't removed it;
 * everyone else gets generated Tessera art. (Avatars elsewhere on the site are unaffected.)
 */

import { supabaseAdmin } from '@/lib/sync/supabase-admin';

/** Versioned so the record shows exactly what each DRep agreed to. */
export const ART_STATEMENT_V1 =
  'I own this image, or hold the rights to license it, and I allow ADApolis to put it on my DRep cards and the NFTs minted from them. ' +
  'It does not use anyone else’s artwork, photos, logos or characters without permission. ' +
  'I understand ADApolis can remove it at any time and use generated art instead.';

export interface CardArtRow {
  drep_id: string;
  image_url: string;
  attested_at: string;
  withdrawn: boolean;
  removed: boolean;
  removed_note: string | null;
}

const MISSING = 'Table drep_card_art is missing: run supabase/migrations/029_card_art.sql in the Supabase SQL Editor.';
const TTL_MS = 60_000;
let cache: { at: number; map: Map<string, CardArtRow> } | null = null;

export async function getCardArt(force = false): Promise<Map<string, CardArtRow>> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.map;
  const map = new Map<string, CardArtRow>();
  const { data, error } = await supabaseAdmin.from('drep_card_art').select('drep_id, image_url, attested_at, withdrawn, removed, removed_note');
  if (error) {
    // No table yet means nobody has attested, not a broken site.
    if (error.code !== '42P01') console.error(JSON.stringify({ event: 'card_art_read_failed', error: error.message }));
    return map;
  }
  for (const r of (data ?? []) as CardArtRow[]) map.set(r.drep_id, r);
  cache = { at: Date.now(), map };
  return map;
}

/** The DRep's picture if it may go on their cards, else null (generated art). */
export function approvedArt(row: CardArtRow | undefined, currentImage: string | null): string | null {
  if (!row || row.withdrawn || row.removed || !currentImage) return null;
  return row.image_url === currentImage ? currentImage : null;
}

export async function attestCardArt(drepId: string, imageUrl: string): Promise<void> {
  const { error } = await supabaseAdmin.from('drep_card_art').upsert({
    drep_id: drepId,
    image_url: imageUrl,
    statement: ART_STATEMENT_V1,
    attested_at: new Date().toISOString(),
    withdrawn: false,
    // A fresh attestation doesn't undo a removal: only ADApolis can restore.
  });
  if (error) throw new Error(error.code === '42P01' ? MISSING : `Couldn't save the attestation: ${error.message}`);
  cache = null;
}

export async function withdrawCardArt(drepId: string): Promise<void> {
  const { error } = await supabaseAdmin.from('drep_card_art').update({ withdrawn: true }).eq('drep_id', drepId);
  if (error) throw new Error(error.code === '42P01' ? MISSING : `Couldn't withdraw the art: ${error.message}`);
  cache = null;
}
