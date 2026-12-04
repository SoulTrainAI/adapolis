/** Turns a card (and the DRep's party fit) into the inputs for their Tessera art. */

import type { CardSummary } from '@/lib/cards/types';
import { tierFor } from '@/lib/cards/types';
import type { Affiliation } from '@/lib/parties/platforms';
import type { Scores } from '@/lib/parties/infer';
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

/**
 * Colour weight per party from how often the DRep's votes agree with each platform.
 * Squared above a 35% floor, so a clear lean dominates and weak overlaps stay small.
 */
export function partyMix(scores: Scores | null): Partial<Record<Affiliation, number>> {
  const out: Partial<Record<Affiliation, number>> = {};
  if (!scores) return out;
  for (const [party, s] of Object.entries(scores) as Array<[Affiliation, { agree: number; total: number }]>) {
    if (s.total < 3) continue;
    const w = Math.max(0, s.agree / s.total - 0.35) ** 2;
    if (w > 0) out[party] = w;
  }
  return out;
}

export function artInputFor(card: CardSummary, scores: Scores | null): ArtInput {
  const s = card.season;
  const seasonSeen = s.votes + s.missed;
  return {
    drepId: card.drep_id,
    season: s.window,
    lead: card.party ?? 'independent',
    mix: partyMix(scores),
    participation: seasonSeen > 0 ? s.votes / seasonSeen : card.participation ?? 0,
    careerVotes: card.lifetime.votes,
    ada: card.ada,
    delegators: card.delegators,
    govscore: card.govscore,
    rationaleRate: card.lifetime.rationale_rate,
    early: s.early,
    veteran: card.archetype?.id === 'veteran' || card.abilities.some((a) => a.id === 'veteran'),
    tier: artTier(card.rank),
  };
}
