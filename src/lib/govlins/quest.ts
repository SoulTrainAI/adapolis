import { act, endRound, startBattle, type Battle, type HeroMap } from './battle';
import { hashSeed, roller } from './dice';
import { EVENTS, eventById } from './events';
import type { FoeKind } from './foes';
import type { CheckId, Hero } from './hero';
import { ITEMS, type Item, type Rarity } from './items';

/** Quests: short runs of rooms ending in a king. Hit points carry over from room to room. */

export type QuestId = 'gate' | 'library' | 'vault' | 'backlog';
export type RoomKind = 'fight' | 'elite' | 'treasure' | 'event' | 'camp' | 'king';

export interface QuestDef {
  id: QuestId;
  name: string;
  blurb: string;
  tier: 1 | 2 | 3;
  /** Suggested hero level. */
  level: number;
  king: FoeKind;
  needs: QuestId | null;
  swarms: FoeKind[][];
  endless?: boolean;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'gate', name: 'The Snoozing Gate', blurb: 'The guards at the gate fell asleep three epochs ago. Something moved in.', tier: 1, level: 1, king: 'king_snooze', needs: null,
    swarms: [['nibbler', 'snoozer', 'snoozer'], ['snoozer', 'sneak', 'nibbler'], ['hoarder', 'snoozer', 'nibbler'], ['nibbler', 'nibbler', 'snoozer']],
  },
  {
    id: 'library', name: 'The Unread Library', blurb: 'Every document ever skipped is kept here. They’ve started to stir.', tier: 2, level: 4, king: 'unread', needs: 'gate',
    swarms: [['fudder', 'nibbler', 'snoozer'], ['sneak', 'sneak', 'fudder'], ['hoarder', 'fudder', 'nibbler'], ['nibbler', 'nibbler', 'sneak', 'snoozer']],
  },
  {
    id: 'vault', name: 'The Hoarder King’s Vault', blurb: 'All the votes nobody cast, stacked to the ceiling. He counts them every night.', tier: 3, level: 7, king: 'hoarder_king', needs: 'library',
    swarms: [['hoarder', 'hoarder', 'sneak'], ['fudder', 'fudder', 'nibbler', 'snoozer'], ['hoarder', 'sneak', 'sneak', 'nibbler'], ['nibbler', 'hoarder', 'fudder', 'snoozer']],
  },
  {
    id: 'backlog', name: 'The Bottomless Backlog', blurb: 'There is no last page. See how deep you can get.', tier: 3, level: 9, king: 'overlord', needs: 'vault', endless: true,
    swarms: [['hoarder', 'sneak', 'fudder', 'nibbler'], ['fudder', 'fudder', 'sneak', 'snoozer'], ['nibbler', 'nibbler', 'hoarder', 'sneak'], ['hoarder', 'hoarder', 'fudder', 'snoozer']],
  },
];

export const questById = (id: string): QuestDef => QUESTS.find((q) => q.id === id) ?? QUESTS[0];

const ROOMS_PER_FLOOR = 6;
const SCALE: Record<1 | 2 | 3, Battle['scale']> = { 1: { hp: 1, bite: 0 }, 2: { hp: 1.5, bite: 2 }, 3: { hp: 2, bite: 4 } };

export interface Found {
  id: string;
  /** Whether it was already owned, so it improves instead. */
  again: boolean;
}

export type Scene =
  | { at: 'doors'; doors: RoomKind[] }
  | { at: 'battle'; room: RoomKind; battle: Battle }
  | { at: 'spoils'; room: RoomKind; xp: number; item: string | null }
  | { at: 'treasure'; options: string[] }
  | { at: 'event'; event: string; result: EventResult | null }
  | { at: 'camp'; healed: number }
  | { at: 'over'; won: boolean };

export interface EventResult {
  option: number;
  heroId: string;
  roll: number;
  bonus: number;
  dc: number;
  won: boolean;
  text: string;
  item: string | null;
}

export interface Run {
  quest: QuestId;
  rng: number;
  party: string[];
  /** Rooms cleared so far. */
  step: number;
  hp: Record<string, number>;
  revived: string[];
  xp: number;
  found: string[];
  seenEvents: string[];
  scene: Scene;
}

export const roomsIn = (q: QuestDef) => (q.endless ? null : ROOMS_PER_FLOOR);
export const floorOf = (step: number) => Math.floor(step / ROOMS_PER_FLOOR) + 1;

function doorsFor(q: QuestDef, step: number, r: ReturnType<typeof roller>): RoomKind[] {
  switch (step % ROOMS_PER_FLOOR) {
    case 0:
      return ['fight'];
    case 1:
      return r.unit() < 0.5 ? ['event', 'elite'] : ['event', 'treasure'];
    case 2:
      return ['fight', 'event'];
    case 3:
      return ['elite', 'fight'];
    case 4:
      return ['camp', 'treasure'];
    default:
      return ['king'];
  }
}

export function startRun(quest: QuestId, heroes: Hero[], seed: string): Run {
  const run: Run = {
    quest, rng: hashSeed(seed), party: heroes.map((h) => h.id), step: 0, hp: Object.fromEntries(heroes.map((h) => [h.id, h.stats.hp])),
    revived: [], xp: 0, found: [], seenEvents: [], scene: { at: 'doors', doors: ['fight'] },
  };
  return run;
}

function scaleFor(q: QuestDef, step: number): Battle['scale'] {
  const s = SCALE[q.tier];
  const floor = q.endless ? floorOf(step) - 1 : 0;
  return { hp: s.hp * (1 + floor * 0.3), bite: s.bite + floor * 2 };
}

const XP: Record<RoomKind, (tier: number) => number> = {
  fight: (t) => 10 + 8 * t, elite: (t) => 20 + 12 * t, king: (t) => 35 + 25 * t, event: () => 0, treasure: () => 0, camp: () => 0,
};

const WEIGHTS: Record<1 | 2 | 3, Record<Exclude<Rarity, 'relic'>, number>> = {
  1: { common: 72, rare: 26, epic: 2 },
  2: { common: 42, rare: 46, epic: 12 },
  3: { common: 18, rare: 54, epic: 28 },
};

/** A random item for a tier. Relics never appear here: they only come from real governance actions. */
export function rollLoot(tier: 1 | 2 | 3, r: ReturnType<typeof roller>, not: string[] = []): Item {
  const w = WEIGHTS[tier];
  let n = r.unit() * 100;
  const rarity = (['common', 'rare', 'epic'] as const).find((k) => (n -= w[k]) < 0) ?? 'common';
  const pool = ITEMS.filter((i) => i.rarity === rarity && !not.includes(i.id));
  return r.pick(pool.length ? pool : ITEMS.filter((i) => i.rarity !== 'relic'));
}

const roomTier = (q: QuestDef, kind: RoomKind): 1 | 2 | 3 => Math.min(3, q.tier + (kind === 'elite' || kind === 'king' ? 1 : 0)) as 1 | 2 | 3;

export function enter(run: Run, kind: RoomKind, heroes: HeroMap): Run {
  if (run.scene.at !== 'doors' || !run.scene.doors.includes(kind)) return run;
  const next = structuredClone(run);
  const q = questById(run.quest);
  const r = roller(next);
  const party = run.party.map((id) => heroes.get(id)).filter((h): h is Hero => Boolean(h));
  if (kind === 'fight' || kind === 'elite' || kind === 'king') {
    const kinds: FoeKind[] = kind === 'king' ? [q.king, r.pick(['nibbler', 'snoozer'] as const)] : kind === 'elite' ? ['chief', r.pick(['nibbler', 'snoozer', 'sneak'] as const)] : r.pick(q.swarms);
    const seed = Math.floor(r.unit() * 4294967296);
    next.scene = { at: 'battle', room: kind, battle: startBattle(party, next.hp, kinds, scaleFor(q, run.step), seed, next.revived) };
  } else if (kind === 'treasure') {
    const a = rollLoot(roomTier(q, kind), r);
    next.scene = { at: 'treasure', options: [a.id, rollLoot(roomTier(q, kind), r, [a.id]).id] };
  } else if (kind === 'event') {
    const fresh = EVENTS.filter((e) => !run.seenEvents.includes(e.id));
    const e = r.pick(fresh.length ? fresh : EVENTS);
    next.seenEvents = fresh.length ? [...next.seenEvents, e.id] : [e.id];
    next.scene = { at: 'event', event: e.id, result: null };
  } else {
    let healed = 0;
    for (const h of party) {
      const before = next.hp[h.id] ?? 0;
      next.hp[h.id] = Math.min(h.stats.hp, before + Math.ceil(h.stats.hp * 0.5));
      healed += next.hp[h.id] - before;
    }
    next.scene = { at: 'camp', healed };
  }
  return next;
}

/** Writes a finished fight back to the run: hit points, XP and perhaps an item. */
function settle(run: Run, heroes: HeroMap): Run {
  if (run.scene.at !== 'battle' || !run.scene.battle.outcome) return run;
  const { battle, room } = run.scene;
  run.revived = battle.fighters.filter((f) => f.revived).map((f) => f.id);
  if (battle.outcome === 'lost') {
    for (const f of battle.fighters) run.hp[f.id] = 0;
    run.scene = { at: 'over', won: false };
    return run;
  }
  const q = questById(run.quest);
  const r = roller(run);
  for (const f of battle.fighters) {
    const h = heroes.get(f.id);
    if (h) run.hp[f.id] = Math.min(h.stats.hp, f.hp > 0 ? f.hp + h.mods.mend : Math.ceil(h.stats.hp / 4));
  }
  const xp = XP[room](q.tier);
  const drops = room === 'king' || room === 'elite' || r.unit() < 0.2;
  const item = drops ? rollLoot(roomTier(q, room), r).id : null;
  run.xp += xp;
  if (item) run.found.push(item);
  run.scene = { at: 'spoils', room, xp, item };
  return run;
}

export function fight(run: Run, heroes: HeroMap, move: { type: 'strike' | 'skill'; heroId: string; foeKey?: string } | { type: 'end' }): Run {
  if (run.scene.at !== 'battle') return run;
  const before = run.scene.battle;
  const battle = move.type === 'end' ? endRound(before, heroes) : act(before, heroes, move.heroId, move.type, move.foeKey);
  return battle === before ? run : { ...run, scene: { ...run.scene, battle } };
}

/** Leaves a finished fight, after the screen has shown its last blow. */
export function finishFight(run: Run, heroes: HeroMap): Run {
  return settle(structuredClone(run), heroes);
}

export function takeTreasure(run: Run, id: string): Run {
  if (run.scene.at !== 'treasure' || !run.scene.options.includes(id)) return run;
  return moveOn({ ...run, found: [...run.found, id] });
}

export function checkBonus(h: Hero, check: CheckId): number {
  return h.checks[check] + h.mods.luck;
}

export function tryEvent(run: Run, heroes: HeroMap, option: number, heroId: string): Run {
  const h = heroes.get(heroId);
  if (run.scene.at !== 'event' || run.scene.result || !h) return run;
  const next = structuredClone(run);
  const r = roller(next);
  const q = questById(run.quest);
  const o = eventById(run.scene.event).options[option] ?? eventById(run.scene.event).options[0];
  const dc = o.dc + (q.tier - 1) * 2;
  const roll = r.die(20);
  const bonus = checkBonus(h, o.check);
  const won = roll === 20 || (roll !== 1 && roll + bonus >= dc);
  let item: string | null = null;
  if (won) {
    if (o.win.item) {
      item = rollLoot(q.tier, r).id;
      next.found.push(item);
    }
    if (o.win.heal) for (const id of next.party) next.hp[id] = Math.min(heroes.get(id)?.stats.hp ?? 0, (next.hp[id] ?? 0) + o.win.heal);
    next.xp += (o.win.xp ?? 0) + 5 + 5 * q.tier;
  } else if (o.lose.hurt) next.hp[heroId] = Math.max(1, (next.hp[heroId] ?? 1) - o.lose.hurt - (q.tier - 1) * 2);
  next.scene = { at: 'event', event: run.scene.event, result: { option, heroId, roll, bonus, dc, won, text: won ? o.win.text : o.lose.text, item } };
  return next;
}

/** On to the next pair of doors, or out of the dungeon after the king. */
export function moveOn(run: Run): Run {
  const s = run.scene;
  if (s.at === 'doors' || s.at === 'battle' || s.at === 'over') return run;
  const q = questById(run.quest);
  const next = structuredClone(run);
  next.step++;
  if (!q.endless && s.at === 'spoils' && s.room === 'king') next.scene = { at: 'over', won: true };
  else next.scene = { at: 'doors', doors: doorsFor(q, next.step, roller(next)) };
  return next;
}
