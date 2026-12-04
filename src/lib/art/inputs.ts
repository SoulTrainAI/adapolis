/** Turns a card into the inputs for its Tessera art. */

import type { CardSummary } from '@/lib/cards/types';
import { tierFor } from '@/lib/cards/types';
import type { ArtInput, ArtTier } from './drep-art';

/** Card foil → art finish. All-Stars (top 10) get metal or jewel tiles. */
export function artTier(rank: number | null): ArtTier {
  const label = tierFor(rank).label;
  if (label === 'Legend') return 'gold';
  if (label === 'Silver') return 'silver';
  if (label === 'Bronze') return 'bronze';
  if (label === 'Holographic') return 'holo';
  return 'common';
}

/** A finished season's own numbers, for the art frozen on that season's minted card. */
export interface FinishedSeason {
  window: number;
  votes: number;
  missed: number;
  early: number;
  /** All-Star edition, or null for a Season Card */
  edition: 'gold' | 'silver' | 'bronze' | 'holo' | null;
}

/** Art for the live card (current season), or for a finished season's minted card when `season` is given. */
export function artInputFor(card: CardSummary, season?: FinishedSeason): ArtInput {
  const s = season ?? { window: card.season.window, votes: card.season.votes, missed: card.season.missed, early: card.season.early };
  const seen = s.votes + s.missed;
  return {
    drepId: card.drep_id,
    season: s.window,
    votes: card.vote_mix ?? { yes: 0, no: 0, abstain: 0 },
    participation: seen > 0 ? s.votes / seen : card.participation ?? 0,
    careerVotes: card.lifetime.votes,
    ada: card.ada,
    delegators: card.delegators,
    govscore: card.govscore,
    rationaleRate: card.lifetime.rationale_rate,
    early: s.early,
    veteran: card.archetype?.id === 'veteran' || card.abilities.some((a) => a.id === 'veteran'),
    // Minted cards: the All-Star edition decides the finish. Live cards: the scoreboard foil.
    tier: season ? season.edition ?? 'common' : artTier(card.rank),
  };
}
