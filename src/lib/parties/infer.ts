/**
 * Places a DRep in the party whose platform their votes agree with most.
 * Abstains don't count. Parties are ranked by the Wilson lower bound of their
 * agreement rate (as GovScore is), so more evidence beats a perfect rate on a
 * handful of votes. A DRep stays a Wildcard (independent) unless the evidence is clear.
 */

import { wilsonLowerBound } from '@/lib/scoring/confidence';
import { PARTIES, predict, type Affiliation, type PartyId, type PartyProposal } from './platforms';

export const MIN_SCORABLE = 15;      // votes with at least one platform stance
export const MIN_PARTY_VOTES = 10;   // stances needed before a party can win
export const MIN_AGREEMENT = 0.65;
export const MIN_MARGIN = 0.08;

export type Scores = Record<PartyId, { agree: number; total: number }>;

export interface Placement {
  party: Affiliation;
  scores: Scores;
  scorable: number;
}

export function placeDrep(votes: Array<{ proposal_id: string; vote: 'yes' | 'no' | 'abstain' }>, proposals: Map<string, PartyProposal>): Placement {
  const scores = Object.fromEntries(PARTIES.map((p) => [p.id, { agree: 0, total: 0 }])) as Scores;
  let scorable = 0;
  for (const v of votes) {
    if (v.vote === 'abstain') continue;
    const p = proposals.get(v.proposal_id);
    if (!p) continue;
    const said = v.vote === 'yes' ? 1 : 0;
    let any = false;
    for (const party of PARTIES) {
      const want = predict(party.id, p);
      if (want === null) continue;
      any = true;
      scores[party.id].total++;
      if (want === said) scores[party.id].agree++;
    }
    if (any) scorable++;
  }

  const ranked = PARTIES.map((p) => ({ id: p.id, ...scores[p.id] }))
    .filter((s) => s.total >= MIN_PARTY_VOTES)
    .map((s) => ({ id: s.id, rate: s.agree / s.total, lb: wilsonLowerBound(s.agree, s.total) }))
    .sort((a, b) => b.lb - a.lb);
  const [best, next] = ranked;
  const clear = scorable >= MIN_SCORABLE && best && best.rate >= MIN_AGREEMENT && (!next || best.lb - next.lb >= MIN_MARGIN);
  return { party: clear ? best.id : 'independent', scores, scorable };
}

/** The platform closest to a quiz taker's answers (0–1 per topic, with weights). */
export function closestParty(answers: Record<string, { value: number; weight: number }>): Array<{ id: PartyId; fit: number }> {
  return PARTIES.map((p) => {
    let dist = 0;
    let weight = 0;
    for (const [topic, pos] of Object.entries(p.quiz)) {
      const a = answers[topic];
      if (!a || a.weight <= 0) continue;
      dist += a.weight * Math.abs(a.value - pos);
      weight += a.weight;
    }
    return { id: p.id, fit: weight > 0 ? 1 - dist / weight : 0 };
  }).sort((a, b) => b.fit - a.fit);
}
