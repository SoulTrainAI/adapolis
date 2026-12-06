import { describe, expect, it } from 'vitest';
import { buildDailyRecap, lastFullDay, type RecapInput, type RecapRacer } from './recap';
import type { PointEvent } from './points';

const DAY = 86_400;
const S = 1_800_000_000;

function racer(id: string, name: string | null, events: Array<Partial<PointEvent> & { t: number; kind: PointEvent['kind']; pts: number }>, x: string | null = null): RecapRacer {
  return { drep_id: id, name, x_handle: x, events: events as PointEvent[], points: events.reduce((s, e) => s + e.pts, 0) };
}

// Day 1: A takes an early lead. Day 2: C votes twice (once early, with a rationale) and climbs to 2nd; B keeps a streak; D misses.
const race: RecapInput = {
  label: 'Season 2',
  starts_at: S,
  ends_at: S + 30 * DAY,
  field: 40,
  proposals: { p1: { title: 'Treasury: Fund the thing', open: true }, p2: { title: 'Old action', open: false } },
  racers: [
    racer('drep1a', 'Alpha', [{ t: S + 100, kind: 'votes', pts: 60, proposal_id: 'p2', vote: 'yes' }], 'alpha_x'),
    racer('drep1b', 'Bravo', [{ t: S + 200, kind: 'votes', pts: 40, proposal_id: 'p2', vote: 'no' }, { t: S + DAY + 500, kind: 'streak', pts: 10, run: 3 }]),
    racer('drep1c', 'Charlie', [
      { t: S + DAY + 300, kind: 'votes', pts: 10, proposal_id: 'p1', vote: 'abstain' },
      { t: S + DAY + 300, kind: 'rationales', pts: 0 },
      { t: S + DAY + 300, kind: 'fresh', pts: 5 },
      { t: S + DAY + 300, kind: 'early', pts: 5 },
      { t: S + DAY + 310, kind: 'votes', pts: 35, proposal_id: 'p2' },
    ], 'charlie_x'),
    racer('drep1d', 'Delta', [{ t: S + 300, kind: 'votes', pts: 30, proposal_id: 'p2' }, { t: S + DAY + 400, kind: 'missed', pts: 0, proposal_id: 'p2' }]),
    racer('drep1e', null, [{ t: S + 400, kind: 'votes', pts: 20, proposal_id: 'p2' }]),
  ],
};

describe('buildDailyRecap', () => {
  it('reports a finished day: leader, gap, movers, open actions and misses', () => {
    const r = buildDailyRecap(race, 2, S + 3 * DAY)!;
    expect(r.day).toBe(2);
    expect(r.final).toBe(false);
    expect(r.discord).toContain('Day 2 of 30');
    expect(r.discord).toContain('Alpha');
    expect(r.discord).toMatch(/Charlie\*\* sits 2nd on 55, just 5 points back/);
    expect(r.discord).toContain('Charlie** climbs **5th → 2nd** with an early vote *and* a rationale: +55');
    expect(r.discord).toContain('Treasury: Fund the thing');
    expect(r.discord).not.toContain('Old action** ·');
    expect(r.discord).toContain('1 racer let an action close');
    expect(r.x).toContain('Alpha @alpha_x');
    expect(r.x_reply).toContain('@charlie_x 5th → 2nd');
    expect(r.x_next).toBeNull();
    expect(r.drep_ids).toEqual(expect.arrayContaining(['drep1a', 'drep1b', 'drep1c']));
  });

  it('never says which way anyone voted (Cardinal Rule)', () => {
    const r = buildDailyRecap(race, 2, S + 3 * DAY)!;
    for (const text of [r.discord, r.x, r.x_reply]) expect(text).not.toMatch(/\b(voted|votes) (yes|no|abstain)\b|\bYes\b|\bAbstain\b/i);
  });

  it('counts the biggest single vote by everything that landed with it', () => {
    expect(buildDailyRecap(race, 2, S + 3 * DAY)!.discord).toContain('One vote paid up to **35** today');
  });

  it('calls a new leader', () => {
    const swing: RecapInput = { ...race, racers: [...race.racers, racer('drep1f', 'Foxtrot', [{ t: S + DAY + 50, kind: 'votes', pts: 100 }])] };
    expect(buildDailyRecap(swing, 2, S + 3 * DAY)!.discord).toContain('**New leader!**');
  });

  it('adds the next season’s draft near the end and calls full time once the season is over', () => {
    const next = { label: 'Preseason', starts_at: race.ends_at, locks_at: race.ends_at + DAY, ends_at: race.ends_at + 30 * DAY };
    const live = buildDailyRecap({ ...race, next }, 30, race.ends_at - 3600)!;
    expect(live.final).toBe(false);
    expect(live.x).toContain('FINAL DAY');
    expect(live.x_next).toContain('PRESEASON kicks off right after the whistle');
    expect(live.discord).toContain('Rosters lock');
    expect(live.x_next).toContain('https://www.adapolis.net');
    expect(live.discord).not.toMatch(/adapolis\.net\/\w/);
    const done = buildDailyRecap({ ...race, next }, 30, race.ends_at + 60)!;
    expect(done.final).toBe(true);
    expect(done.discord).toContain('FULL TIME');
    expect(done.discord).toContain('🏆 **Alpha** takes the Season 2');
    expect(done.x_next).toContain('PRESEASON is live');
    expect(buildDailyRecap({ ...race, next }, 10, S + 11 * DAY)!.x_next).toBeNull();
  });

  it('returns null for days outside the season and for an empty race', () => {
    expect(buildDailyRecap(race, 0)).toBeNull();
    expect(buildDailyRecap(race, 31)).toBeNull();
    expect(buildDailyRecap({ ...race, racers: [] }, 2)).toBeNull();
  });
});

describe('lastFullDay', () => {
  it('counts finished days and stops at the season end', () => {
    expect(lastFullDay(race, S + DAY / 2)).toBe(0);
    expect(lastFullDay(race, S + 2 * DAY + 5)).toBe(2);
    expect(lastFullDay(race, race.ends_at + 10 * DAY)).toBe(30);
  });
});
