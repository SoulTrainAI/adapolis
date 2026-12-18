import { describe, expect, it } from 'vitest';
import { placeholderCard } from '@/components/cards/useCards';
import type { CardSummary } from '@/lib/cards/types';
import { blocked } from './battle';
import type { Boss } from './boss';
import { xpForLevel } from './hero';
import { applyStep, type Step } from './replay';
import { startRun, type Run } from './quest';
import { EMPTY_SAVE, gainItem, type Save } from './save';
import { acceptSave, bindProgress, choosePathServer, GameError, lootBossServer, settleQuest, startQuest, stateFor, type Deps, type HeldAsset, type RunRow, type Store, type Wallet } from './server';
import { copyKey, heroesFrom, type Chronicle } from './snapshot';

const card = (id: string, cls: string): CardSummary => ({
  ...placeholderCard({ drep_id: id, name: `DRep ${id}`, image: null, ada: 5_000_000, delegators: 100 }),
  drep_class: { id: cls, label: cls, avg_ada: 1 },
  participation: 0.9,
  lifetime: { votes: 120, points: 0, seasons: 5, rationale_rate: 0.8, substantive_rate: 0.5, early_rate: 0.5, missed: 2, first_epoch: 600, tenure_epochs: 70 },
  recent: { votes: 4, missed: 0 },
  draft_cost: 2,
});
const CARDS = ['power_player', 'influencer', 'peoples_hero', 'freedom_fighter', 'whale_watcher'].map((c, i) => card(`d${i}`, c));
const PARTY = CARDS.map((c) => c.drep_id);
const ME = 'stake_me';
const COPY: HeldAsset = { network: 'preprod', policy_id: 'pol', asset_name: 'ADPT1', drep_id: 'd0' };
const xpTo = (level: number) => Array.from({ length: level - 1 }, (_, i) => xpForLevel(i + 1)).reduce((a, b) => a + b, 0);

function setup(held: HeldAsset[] = [], bosses: Boss[] = []) {
  const wallets = new Map<string, Wallet>();
  const chron = new Map<string, Chronicle>();
  const runs = new Map<string, RunRow>();
  let n = 0;
  let clock = Date.parse('2026-12-18T00:00:00Z');
  const store: Store = {
    wallet: async (s) => structuredClone(wallets.get(s) ?? null),
    saveWallet: async (s, w) => void wallets.set(s, structuredClone(w)),
    chronicles: async (a) => a.flatMap((x) => (chron.has(copyKey(x)) ? [structuredClone(chron.get(copyKey(x))!)] : [])),
    saveChronicle: async (c) => void chron.set(copyKey(c), structuredClone(c)),
    createRun: async (r) => void runs.set(r.id, structuredClone(r)),
    run: async (id) => structuredClone(runs.get(id) ?? null),
    voidRuns: async (s, id) => runs.forEach((r) => r.stake_address === s && r.status === 'open' && (!id || r.id === id) && (r.status = 'void')),
    claimRun: async (id) => {
      const r = runs.get(id);
      if (!r || r.status !== 'open') return false;
      r.status = 'settled';
      return true;
    },
  };
  const d: Deps = {
    store,
    cards: async () => new Map(CARDS.map((c) => [c.drep_id, c])),
    held: async () => held,
    bosses: async () => ({ current_epoch: 680, bosses }),
    now: () => new Date(clock),
    newId: () => `id${++n}`,
  };
  return { d, wallets, chron, runs, tick: (ms: number) => (clock += ms) };
}

/** Plays a quest the simple way and returns the move log. */
function play(start: Awaited<ReturnType<typeof startQuest>>): Step[] {
  const heroes = heroesFrom(start.snapshot);
  const map = new Map(heroes.map((h) => [h.id, h]));
  let run: Run = startRun(start.quest, heroes, start.seed);
  const log: Step[] = [];
  for (let i = 0; i < 4000 && run.scene.at !== 'over'; i++) {
    const s = run.scene;
    let step: Step;
    if (s.at === 'doors') step = { t: 'enter', room: s.doors[0] };
    else if (s.at === 'treasure') step = { t: 'take', id: s.options[0] };
    else if (s.at === 'event' && !s.result) step = { t: 'try', option: 0, heroId: heroes[0].id };
    else if (s.at === 'battle') {
      if (s.battle.outcome) step = { t: 'finish' };
      else {
        const foe = s.battle.foes.find((f) => f.hp > 0)!;
        const h = heroes.find((x) => !blocked(s.battle, x, 'strike'));
        step = { t: 'move', move: h ? { type: 'strike', heroId: h.id, foeKey: foe.key } : { type: 'end' } };
      }
    } else step = { t: 'on' };
    run = applyStep(run, map, step)!;
    log.push(step);
  }
  return log;
}

const rejects = async (p: Promise<unknown>, status: number) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(GameError);
  expect((e as GameError).status).toBe(status);
};

describe('checked quests', () => {
  it('counts an honest quest once, to free progress that can later move into a card', async () => {
    const { d, wallets } = setup();
    const start = await startQuest(d, ME, 'gate', PARTY);
    const res = await settleQuest(d, ME, start.id, play(start));
    expect(res.xp).toBeGreaterThan(0);
    const w = wallets.get(ME)!;
    expect(w.save.heroes.d0.xp).toBe(res.xp);
    expect(w.verified.d0.xp).toBe(res.xp);
    await rejects(settleQuest(d, ME, start.id, play(start)), 409);
  });

  it('rejects a doctored log and counts nothing', async () => {
    const { d, wallets, runs } = setup();
    const start = await startQuest(d, ME, 'gate', PARTY);
    const log = play(start);
    const cheat = log.map((s) => (s.t === 'move' && s.move.type === 'end' ? { t: 'finish' as const } : s));
    await rejects(settleQuest(d, ME, start.id, cheat), 422);
    expect(wallets.get(ME)).toBeUndefined();
    expect(runs.get(start.id)!.status).toBe('void');
  });

  it('won’t count someone else’s quest, an expired one, or a locked quest', async () => {
    const { d, tick } = setup();
    const start = await startQuest(d, ME, 'gate', PARTY);
    await rejects(settleQuest(d, 'stake_other', start.id, play(start)), 404);
    tick(49 * 3600_000);
    await rejects(settleQuest(d, ME, start.id, play(start)), 410);
    await rejects(startQuest(d, ME, 'library', PARTY), 400);
  });

  it('starting a new quest closes the old one', async () => {
    const { d } = setup();
    const a = await startQuest(d, ME, 'gate', PARTY);
    await startQuest(d, ME, 'gate', PARTY);
    await rejects(settleQuest(d, ME, a.id, play(a)), 409);
  });
});

describe('card stories', () => {
  it('a held card plays as itself and keeps the XP it earns', async () => {
    const { d, chron, wallets } = setup([COPY]);
    const start = await startQuest(d, ME, 'gate', PARTY);
    expect(start.snapshot.copies.d0).toBeDefined();
    const res = await settleQuest(d, ME, start.id, play(start));
    const c = chron.get(copyKey(COPY))!;
    expect(c.xp).toBe(res.xp);
    expect(c.quests).toBe(1);
    expect(c.history[0].kind).toBe('quest');
    expect(wallets.get(ME)!.save.heroes.d0).toBeUndefined();
    expect(wallets.get(ME)!.verified.d1.xp).toBe(res.xp);
  });

  it('binds checked progress into a blank card once, and resets free progress', async () => {
    const { d, chron, wallets } = setup();
    const start = await startQuest(d, ME, 'gate', PARTY);
    const { xp } = await settleQuest(d, ME, start.id, play(start));
    const holding = setup([COPY]);
    holding.wallets.set(ME, wallets.get(ME)!);
    await bindProgress(holding.d, ME, 'pol', 'ADPT1');
    const c = holding.chron.get(copyKey(COPY))!;
    expect(c.xp).toBe(xp);
    expect(c.bound).toBe(true);
    expect(holding.wallets.get(ME)!.save.heroes.d0.xp).toBe(0);
    expect(holding.wallets.get(ME)!.verified.d0).toBeUndefined();
    await rejects(bindProgress(holding.d, ME, 'pol', 'ADPT1'), 400);
    await rejects(bindProgress(holding.d, ME, 'pol', 'NOTMINE'), 403);
    expect(chron.size).toBe(0);
  });

  it('won’t bind progress from before signing in', async () => {
    const { d } = setup([COPY]);
    await acceptSave(d, ME, { ...EMPTY_SAVE, heroes: { d0: { xp: 99999, path: null, hits: [] } } });
    await rejects(bindProgress(d, ME, 'pol', 'ADPT1'), 400);
  });

  it('paths need the level, and go on the card for a held hero', async () => {
    const { d, chron } = setup([COPY]);
    await rejects(choosePathServer(d, ME, 'd0', 'sentinel'), 400);
    chron.set(copyKey(COPY), { ...COPY, xp: xpTo(5), path: null, hits: [], quests: 3, bound: false, history: [] });
    await rejects(choosePathServer(d, ME, 'd0', 'skald'), 400);
    await choosePathServer(d, ME, 'd0', 'sentinel');
    expect(chron.get(copyKey(COPY))!.path).toBe('sentinel');
    await rejects(choosePathServer(d, ME, 'd0', 'crusader'), 400);
  });

  it('a beaten boss credits the card that voted, once', async () => {
    const votes = Object.fromEntries(PARTY.map((id) => [id, { early: true, quality: 5 }]));
    const boss: Boss = { proposal_id: 'gov1', title: 'T', action_type: 'InfoAction', beast: 'sphinx', ends_epoch: 682, open: true, votes };
    const { d, chron, wallets } = setup([COPY], [boss, { ...boss, proposal_id: 'gov2', votes: {} }]);
    await acceptSave(d, ME, { ...EMPTY_SAVE, party: PARTY });
    await lootBossServer(d, ME, 'gov1');
    expect(chron.get(copyKey(COPY))!.hits).toEqual(['gov1']);
    expect(wallets.get(ME)!.verified.d1.hits).toEqual(['gov1']);
    expect(wallets.get(ME)!.save.items.riddle_stone.rank).toBe(1);
    await rejects(lootBossServer(d, ME, 'gov1'), 409);
    await rejects(lootBossServer(d, ME, 'gov2'), 400);
  });
});

describe('saves from the browser', () => {
  it('takes the first save, then only the party and gear holders', async () => {
    const { d, wallets } = setup();
    const first: Save = { ...gainItem(EMPTY_SAVE, 'quill'), heroes: { d0: { xp: 500, path: null, hits: [] } }, party: ['d0'] };
    await acceptSave(d, ME, first);
    const greedy: Save = { ...gainItem(gainItem(first, 'gavel'), 'quill'), heroes: { d0: { xp: 99999, path: 'sentinel', hits: ['x'] } }, clears: { vault: 9 }, party: ['d0', 'd1'] };
    greedy.items.quill.holder = 'd1';
    const kept = await acceptSave(d, ME, greedy);
    expect(kept.heroes.d0).toEqual({ xp: 500, path: null, hits: [] });
    expect(Object.keys(kept.items)).toEqual(['quill']);
    expect(kept.items.quill).toEqual({ rank: 1, holder: 'd1' });
    expect(kept.clears).toEqual({});
    expect(kept.party).toEqual(['d0', 'd1']);
    expect(wallets.get(ME)!.verified).toEqual({});
  });

  it('reports blank stories for held copies that have none yet', async () => {
    const { d } = setup([COPY]);
    const s = await stateFor(d, ME);
    expect(s.chronicles).toEqual([{ ...COPY, xp: 0, path: null, hits: [], quests: 0, bound: false, history: [] }]);
  });
});
