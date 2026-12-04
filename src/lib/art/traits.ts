/**
 * The card art as NFT traits. Every input that shapes the art is its own trait,
 * so sorting a collection by any one (grid, pattern, symmetry, palette, a party's
 * share) lines up cards whose art looks alike.
 */

import { AFFILIATIONS, partyInfo } from '@/lib/parties/platforms';
import type { CardSummary } from '@/lib/cards/types';
import { recipeString, type DrepArt } from './drep-art';

export const ART_ALGORITHM = 'ADApolis × TesseraArt v1';

export function artTraits(card: Pick<CardSummary, 'card_art' | 'party'>, art: DrepArt | null): Record<string, string | number> {
  if (card.card_art || !art) return { art_source: 'DRep artwork (attested as their own)' };
  const share = new Map(art.traits.mix.map((m) => [m.party, m.share]));
  const out: Record<string, string | number> = {
    art_source: 'TesseraArt algorithmic rendering (not AI)',
    art_algorithm: ART_ALGORITHM,
    art_palette: partyInfo(art.traits.mix[0]?.party ?? card.party ?? 'independent')?.name ?? 'Wildcards',
    art_grid: art.traits.grid,
    art_pattern: art.traits.motif,
    art_symmetry: art.traits.symmetry,
    art_finish: art.traits.finish,
    art_arms: art.traits.arms,
    art_tiles: art.traits.tiles,
    art_turn_deg: art.recipe.r ?? 0,
    // The Tessera recipe: paste it (or the NFT's metadata) into the Tessera Viewer to redraw the art exactly. Chunked to 64-byte strings at mint (CIP-25).
    art_recipe: recipeString(art.recipe),
  };
  // One trait per party, 0–100, so "most Swarm" or "pure Hawks" art sorts together.
  for (const id of AFFILIATIONS) out[`art_mix_${(partyInfo(id)?.short ?? id).toLowerCase()}`] = Math.round((share.get(id) ?? 0) * 100);
  return out;
}
