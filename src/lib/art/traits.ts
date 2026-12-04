/**
 * The card art as NFT traits. Every input that shapes the art is its own trait,
 * so sorting a collection by any one (palette, grid, pattern, symmetry, a colour's
 * share) lines up cards whose art looks alike.
 */

import type { CardSummary } from '@/lib/cards/types';
import { recipeString, type DrepArt } from './drep-art';

export const ART_ALGORITHM = 'ADApolis × TesseraArt v1';

export function artTraits(card: Pick<CardSummary, 'card_art'>, art: DrepArt | null): Record<string, string | number> {
  if (card.card_art || !art) return { art_source: 'DRep artwork (attested as their own)' };
  const out: Record<string, string | number> = {
    art_source: 'TesseraArt algorithmic rendering (not AI)',
    art_algorithm: ART_ALGORITHM,
    art_palette: art.traits.palette,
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
  // Share of tiles, 0–100, in the palette's main (Yes), contrast (No) and muted (Abstain) colours.
  out.art_yes = Math.round(art.traits.mix.yes * 100);
  out.art_no = Math.round(art.traits.mix.no * 100);
  out.art_abstain = Math.round(art.traits.mix.abstain * 100);
  return out;
}
