/**
 * Who may mint which season card (docs/GAME.md 2.3, final rules Jason 2026-12-04).
 * Pure, so finalize.ts and the tests share it. Set once, meant never to change.
 *
 *  - An eligible DRep (registered for the whole season and voted at least once)
 *    has one card that season: a DRep All-Star if they finished top 10, otherwise
 *    a Season Card. Never both.
 *  - The DRep may mint up to 5 of their Season Card, or up to 10 of their All-Star.
 *  - The top 10% of prize-eligible global teams (at least 25 teams) may each mint
 *    1 card per pick (the slot's current DRep, or the DRep it replaced if only they
 *    played); the top 10 teams mint 2 of each.
 *  - The ADApolis house wallet (the public donation wallet, ADAPOLIS_WALLET) may
 *    mint up to 3 of every card (the first is the quality-check pressing).
 *    Capped and disclosed; they may be sold.
 */

export const SEASON_CARD_COPIES = 5;
export const ALL_STAR_COPIES = 10;
export const ALL_STARS = 10;
/** Share of prize-eligible teams that earn copies, with a floor for small seasons. */
export const PRIZE_TEAM_SHARE = 0.1;
export const PRIZE_TEAMS_MIN = 25;
/** The top teams by final rank mint doubles. */
export const DOUBLE_TEAMS = 10;
export const HOUSE_COPIES = 3;
/** claimant for the house copies of every card. */
export const HOUSE_CLAIMANT = 'adapolis';

export type ClaimantType = 'drep' | 'team' | 'delegator' | 'house';

export interface SeasonClaim {
  season_number: number;
  drep_id: string;
  claimant: string;
  claimant_type: ClaimantType;
  copies: number;
  claim_closes_at: string;
}

export interface ClaimInputs {
  season_number: number;
  closes: string;
  /** Eligible DReps (each has a card). */
  eligible: string[];
  /** The top 10 eligible DReps by season points (All-Stars). */
  allStars: string[];
  /** Every prize-eligible global team, best first. */
  prizeTeams: Array<{ stake_address: string; picks: Array<{ drep_id: string; swapped_from?: string | null }> }>;
}

/** How many teams earn copies: 10% of prize-eligible teams, at least 25 (or all of them if fewer). */
export function prizeTeamCount(qualified: number): number {
  return Math.min(qualified, Math.max(PRIZE_TEAMS_MIN, Math.ceil(qualified * PRIZE_TEAM_SHARE)));
}

export function buildSeasonClaims(input: ClaimInputs): SeasonClaim[] {
  const base = { season_number: input.season_number, claim_closes_at: input.closes };
  const eligible = new Set(input.eligible);
  const allStars = new Set(input.allStars);
  const claims: SeasonClaim[] = [];
  for (const drep_id of input.eligible) {
    claims.push({ ...base, drep_id, claimant: drep_id, claimant_type: 'drep', copies: allStars.has(drep_id) ? ALL_STAR_COPIES : SEASON_CARD_COPIES });
    claims.push({ ...base, drep_id, claimant: HOUSE_CLAIMANT, claimant_type: 'house', copies: HOUSE_COPIES });
  }
  input.prizeTeams.slice(0, prizeTeamCount(input.prizeTeams.length)).forEach((team, place) => {
    const got = new Set<string>();
    for (const pick of team.picks) {
      const drep = eligible.has(pick.drep_id) ? pick.drep_id : pick.swapped_from && eligible.has(pick.swapped_from) ? pick.swapped_from : null;
      if (!drep || got.has(drep)) continue;
      got.add(drep);
      claims.push({ ...base, drep_id: drep, claimant: team.stake_address, claimant_type: 'team', copies: place < DOUBLE_TEAMS ? 2 : 1 });
    }
  });
  return claims;
}

/** Registered for the whole season: one registration period covering every epoch from start to end. */
export function registeredAllSeason(periods: Array<{ from: number; to: number | null }> | undefined, startEpoch: number, endEpoch: number): boolean {
  return (periods ?? []).some((p) => p.from <= startEpoch && (p.to === null || p.to > endEpoch));
}
