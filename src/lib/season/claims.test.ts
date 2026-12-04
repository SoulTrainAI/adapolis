import { describe, expect, it } from 'vitest';
import { buildSeasonClaims, HOUSE_CLAIMANT, prizeTeamCount, registeredAllSeason } from './claims';

const base = { season_number: 1, closes: '2027-02-18T00:00:00Z' };
const team = (i: number, picks: Array<{ drep_id: string; swapped_from?: string }> = [{ drep_id: 'a' }]) => ({ stake_address: `s${i}`, picks });

describe('buildSeasonClaims', () => {
  it('gives each DRep 5 Season Cards or 10 All-Stars, and the house 3 of each', () => {
    const claims = buildSeasonClaims({ ...base, eligible: ['a', 'b'], allStars: ['a'], prizeTeams: [] });
    expect(claims.filter((c) => c.claimant_type === 'drep').map((c) => [c.drep_id, c.copies])).toEqual([['a', 10], ['b', 5]]);
    expect(claims.filter((c) => c.claimant === HOUSE_CLAIMANT).map((c) => [c.drep_id, c.copies])).toEqual([['a', 3], ['b', 3]]);
  });

  it('gives each team one card per eligible pick, falling back to the swapped-out DRep', () => {
    const claims = buildSeasonClaims({
      ...base,
      eligible: ['a', 'b', 'old'],
      allStars: [],
      prizeTeams: Array.from({ length: 30 }, (_, i) => team(i, [{ drep_id: 'a' }, { drep_id: 'idle' }, { drep_id: 'new', swapped_from: 'old' }, { drep_id: 'b' }])),
    });
    expect(claims.filter((c) => c.claimant === 's20').map((c) => c.drep_id)).toEqual(['a', 'old', 'b']);
  });

  it('gives the top 10 teams doubles and the rest singles', () => {
    const claims = buildSeasonClaims({ ...base, eligible: ['a'], allStars: [], prizeTeams: Array.from({ length: 30 }, (_, i) => team(i)) });
    const copies = claims.filter((c) => c.claimant_type === 'team').map((c) => c.copies);
    expect(copies.slice(0, 10).every((n) => n === 2)).toBe(true);
    expect(copies.slice(10).every((n) => n === 1)).toBe(true);
  });

  it('pays the top 10% of teams, at least 25', () => {
    expect(prizeTeamCount(12)).toBe(12);
    expect(prizeTeamCount(100)).toBe(25);
    expect(prizeTeamCount(2000)).toBe(200);
    const claims = buildSeasonClaims({ ...base, eligible: ['a'], allStars: [], prizeTeams: Array.from({ length: 300 }, (_, i) => team(i)) });
    expect(claims.filter((c) => c.claimant_type === 'team')).toHaveLength(30);
  });
});

describe('registeredAllSeason', () => {
  it('needs one registration covering the whole season', () => {
    expect(registeredAllSeason([{ from: 600, to: null }], 678, 683)).toBe(true);
    expect(registeredAllSeason([{ from: 679, to: null }], 678, 683)).toBe(false);
    expect(registeredAllSeason([{ from: 600, to: 682 }], 678, 683)).toBe(false);
    expect(registeredAllSeason([{ from: 600, to: 650 }, { from: 680, to: null }], 678, 683)).toBe(false);
    expect(registeredAllSeason(undefined, 678, 683)).toBe(false);
  });
});
