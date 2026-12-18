import type { CardSummary } from '@/lib/cards/types';
import { TEAM_STAR_BUDGET } from '@/lib/season/draft-cost';
import { classOf } from './classes';
import { roller, hashSeed } from './dice';

export const PARTY_SIZE = 5;
export const PARTY_BUDGET = TEAM_STAR_BUDGET;

/** A DRep's price in stars. Cards the player holds join free (Jason, 2026-12-18). */
export const starPrice = (c: CardSummary, held?: ReadonlySet<string>) => (held?.has(c.drep_id) ? 0 : c.draft_cost ?? 1);

export const partyCost = (cards: CardSummary[], held?: ReadonlySet<string>) => cards.reduce((s, c) => s + starPrice(c, held), 0);

/** DReps who voted this season or last. */
export const isActive = (c: CardSummary) => c.recent.votes > 0;

/** A balanced starter party: five classes, inside the star budget. Different seeds give different parties. */
export function suggestParty(cards: CardSummary[], seed: string, held?: ReadonlySet<string>): string[] {
  const r = roller({ rng: hashSeed(seed) });
  const pool = cards.filter((c) => isActive(c) && c.name && !c.do_not_list && c.lifetime.votes >= 20);
  const picks: CardSummary[] = [];
  for (let i = 0; i < PARTY_SIZE; i++) {
    const left = PARTY_BUDGET - partyCost(picks, held) - (PARTY_SIZE - 1 - i);
    const fits = pool.filter((c) => starPrice(c, held) <= Math.max(1, left) && !picks.includes(c));
    const fresh = fits.filter((c) => !picks.some((p) => classOf(p.drep_class?.id).id === classOf(c.drep_class?.id).id));
    const from = fresh.length ? fresh : fits;
    if (!from.length) break;
    // Whoever has shown up most lately out of four random picks: decent starters, not always the same names.
    const recent = (c: CardSummary) => c.recent.votes - c.recent.missed;
    picks.push([r.pick(from), r.pick(from), r.pick(from), r.pick(from)].sort((a, b) => recent(b) - recent(a))[0]);
  }
  return picks.map((p) => p.drep_id);
}
