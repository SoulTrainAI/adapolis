import { describe, expect, it } from 'vitest';
import { buildDailyRecap, closingCta, lastFullDay, type RecapInput, type RecapRacer } from './recap';
import { X_LIMIT, xLength } from './x-length';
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
      { t: S + DAY + 300, kind: 'quality', pts: 5 },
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
    const [hook, moves, stakes, link] = r.x_thread;
    expect(r.x_thread).toHaveLength(4);
    // The single post for the share sheet stands alone: no thread marker, ends with the site.
    expect(r.x_post).not.toContain('🧵');
    expect(r.x_post).toContain('https://www.adapolis.net');
    expect(xLength(r.x_post)).toBeLessThanOrEqual(X_LIMIT);
    expect(hook).toContain('🥇 Alpha @alpha_x · 60');
    expect(hook).toContain('🥈 Charlie @charlie_x · 55');
    expect(hook).toContain('28 days to go');
    expect(hook).not.toContain('…'); // nothing that reads as a cut-off post
    expect(hook).not.toContain('http'); // the link waits for the last reply
    expect(moves).toContain('@charlie_x 5th → 2nd (+55, an early vote + rationale)');
    expect(moves).toContain('1 DRep let an action close');
    expect(stakes).toContain('1 governance action still open: one more chance to climb');
    expect(stakes).toMatch(/Season ends Feb 14 \(08:00 UTC\)/);
    expect(link).toBe(closingCta(false));
    expect(r.drep_ids).toEqual(expect.arrayContaining(['drep1a', 'drep1b', 'drep1c']));
  });

  it('never says which way anyone voted (Cardinal Rule)', () => {
    const r = buildDailyRecap(race, 2, S + 3 * DAY)!;
    for (const text of [r.discord, ...r.x_thread]) expect(text).not.toMatch(/\b(voted|votes) (yes|no|abstain)\b|\bYes\b|\bAbstain\b/i);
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
    expect(live.x_thread[0]).toContain('FINAL DAY');
    expect(live.x_thread.at(-2)).toContain('PRESEASON kicks off right after the whistle');
    expect(live.x_thread.at(-1)).toContain('Follow @ADApolisdotnet');
    expect(live.discord).toContain('Rosters lock');
    expect(live.x_thread.at(-1)).toContain('https://www.adapolis.net');
    expect(live.discord).not.toMatch(/adapolis\.net\/\w/);
    const done = buildDailyRecap({ ...race, next }, 30, race.ends_at + 60)!;
    expect(done.final).toBe(true);
    expect(done.discord).toContain('FULL TIME');
    expect(done.discord).toContain('🏆 **Alpha** takes the Season 2');
    expect(done.x_thread[0]).toContain('FULL TIME! Alpha wins the Season 2');
    expect(done.x_thread.at(-2)).toContain('PRESEASON is live');
    expect(done.x_thread.at(-1)).toContain('Follow @ADApolisdotnet');
    expect(buildDailyRecap({ ...race, next }, 10, S + 11 * DAY)!.x_thread.join('\n')).not.toContain('PRESEASON');
  });

  it('keeps every post within X’s 280, even with long names and handles', () => {
    const long = (id: string, n: string, pts: number) => racer(id, n, [{ t: S + DAY + 10, kind: 'votes', pts }], 'a_very_long_handle_15');
    const crowded: RecapInput = {
      ...race,
      racers: [long('drep1x', 'The Extremely Long Named DRep Collective 🌍🌱', 90), long('drep1y', 'Another Very Long DRep Name Indeed ✨✨', 85), long('drep1z', 'Third Place With A Long Name Too 🚀', 80), ...race.racers],
    };
    for (const day of [1, 2, 30]) for (const post of buildDailyRecap(crowded, day, S + 31 * DAY)!.x_thread) expect(xLength(post)).toBeLessThanOrEqual(X_LIMIT);
  });

  it('always ends with the call to action, and adds the NFT collection only once it is live', () => {
    for (const day of [1, 2, 29, 30]) {
      const thread = buildDailyRecap({ ...race, nfts_live: false }, day, S + 31 * DAY)!.x_thread;
      expect(thread.at(-1)).toBe(closingCta(false));
    }
    expect(closingCta(false)).not.toContain('NFT');
    expect(buildDailyRecap({ ...race, nfts_live: true }, 2, S + 3 * DAY)!.x_thread.at(-1)).toContain('🖼️ Explore the NFT collection');
    for (const live of [false, true]) {
      const cta = closingCta(live);
      expect(cta).toContain('Follow @ADApolisdotnet');
      expect(cta).toContain('https://www.adapolis.net');
      expect(cta).toContain('DRep Match-maker quiz');
      expect(cta).toContain('Play Cardanathon for free');
      expect(xLength(cta)).toBeLessThanOrEqual(X_LIMIT);
    }
  });

  it('says when one vote could flip the lead, and calls a dead heat', () => {
    const tight: RecapInput = { ...race, racers: [...race.racers.filter((r) => r.drep_id !== 'drep1a'), racer('drep1a', 'Alpha', [{ t: S + 100, kind: 'votes', pts: 56 }])] };
    expect(buildDailyRecap(tight, 2, S + 3 * DAY)!.x_thread[0]).toMatch(/one good vote could flip it|single early, explained vote/);
    const level: RecapInput = { ...race, racers: [...race.racers.filter((r) => r.drep_id !== 'drep1a'), racer('drep1a', 'Alpha', [{ t: S + 100, kind: 'votes', pts: 55 }])] };
    expect(buildDailyRecap(level, 2, S + 3 * DAY)!.x_thread[0]).toContain('Dead heat');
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
