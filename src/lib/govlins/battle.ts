import { roller } from './dice';
import { FOES, MINION, type FoeKind } from './foes';
import type { Hero } from './hero';

/**
 * Turn-based fights. Each round the party shares a pool of stars to strike or
 * use class skills; heroes who don't act rest and raise their guard; then the
 * govlins do what they said they'd do. Pure: every move returns a new battle.
 */

export const BASE_STARS = 5;
const MAX_FOES = 5;
/** From this round the deadline closes in: every bite gets worse each round, so no fight can stall. */
export const DEADLINE_ROUND = 7;
const DEADLINE_BITE = 3;

export const deadlineBite = (round: number) => Math.max(0, round - DEADLINE_ROUND + 1) * DEADLINE_BITE;

export interface Fighter {
  id: string;
  hp: number;
  maxHp: number;
  guard: number;
  acted: boolean;
  revived: boolean;
}

export interface Intent {
  kind: 'bite' | 'spread' | 'nap' | 'call' | 'snared';
  target: string | null;
  damage: number;
}

export interface Foe {
  key: string;
  kind: FoeKind;
  hp: number;
  maxHp: number;
  bite: number;
  /** Rounds this foe has been in the fight. */
  age: number;
  snared: boolean;
  intent: Intent;
}

/** Something to show on screen: damage, healing or guard on one hero or foe. */
export interface Hit {
  on: string;
  kind: 'hurt' | 'crit' | 'heal' | 'guard' | 'ko' | 'up';
  amount: number;
}

export interface Battle {
  rng: number;
  round: number;
  stars: number;
  maxStars: number;
  scale: { hp: number; bite: number };
  fighters: Fighter[];
  foes: Foe[];
  /** Strike bonus from Anthem this round, and who sang it. */
  anthem: { power: number; by: string } | null;
  /** What the last move did. `n` changes on every move so the screen knows to replay it. */
  last: { n: number; text: string; hits: Hit[] };
  outcome: 'won' | 'lost' | null;
}

export type HeroMap = Map<string, Hero>;

function makeFoe(kind: FoeKind, index: number, scale: Battle['scale']): Foe {
  const hp = Math.round(FOES[kind].hp * scale.hp);
  return { key: `${kind}-${index}`, kind, hp, maxHp: hp, bite: FOES[kind].bite + scale.bite, age: 0, snared: false, intent: { kind: 'nap', target: null, damage: 0 } };
}

const alive = (b: Battle) => b.fighters.filter((f) => f.hp > 0);

function plan(b: Battle): void {
  const r = roller(b);
  const standing = alive(b);
  if (!standing.length) return;
  for (const foe of b.foes) {
    if (foe.hp <= 0) continue;
    const trait = FOES[foe.kind].trait;
    const bite = trait === 'grow' ? foe.bite + foe.age * 3 : trait === 'king' && foe.hp * 2 < foe.maxHp ? foe.bite + 2 : foe.bite;
    const late = deadlineBite(b.round);
    const random = r.pick(standing).id;
    if (trait === 'nap' && foe.age % 2 === 1) foe.intent = { kind: 'nap', target: null, damage: 0 };
    else if (trait === 'spread') foe.intent = { kind: 'spread', target: null, damage: foe.bite + late };
    else if (trait === 'sneaky') foe.intent = { kind: 'bite', target: standing.slice().sort((x, y) => x.hp - y.hp)[0].id, damage: bite + late };
    else if (trait === 'king' && foe.age % 3 === 2 && b.foes.filter((f) => f.hp > 0).length < MAX_FOES) foe.intent = { kind: 'call', target: null, damage: 0 };
    else foe.intent = { kind: 'bite', target: random, damage: bite + late };
  }
}

export function startBattle(heroes: Hero[], hp: Record<string, number>, kinds: FoeKind[], scale: Battle['scale'], seed: number, revived: string[] = []): Battle {
  const maxStars = BASE_STARS + Math.min(2, heroes.reduce((s, h) => s + h.mods.stars, 0));
  const b: Battle = {
    rng: seed,
    round: 1,
    stars: maxStars,
    maxStars,
    scale,
    fighters: heroes.map((h) => ({ id: h.id, hp: Math.min(h.stats.hp, hp[h.id] ?? h.stats.hp), maxHp: h.stats.hp, guard: h.mods.shield, acted: false, revived: revived.includes(h.id) })),
    foes: kinds.map((k, i) => makeFoe(k, i, scale)),
    anthem: null,
    last: { n: 0, text: '', hits: [] },
    outcome: null,
  };
  plan(b);
  return b;
}

function rollPower(b: Battle, h: Hero): { total: number; crit: boolean } {
  const r = roller(b);
  const floor = Math.min(h.mods.minRoll, h.stats.die - 1);
  const first = Math.max(floor, r.die(h.stats.die));
  const crit = h.mods.crit > 0 && first > h.stats.die - h.mods.crit;
  return { total: first + (crit ? r.die(h.stats.die) : 0), crit };
}

function wound(foe: Foe, amount: number, crit: boolean, hits: Hit[]): void {
  foe.hp = Math.max(0, foe.hp - amount);
  hits.push({ on: foe.key, kind: crit ? 'crit' : 'hurt', amount });
  if (foe.hp === 0) hits.push({ on: foe.key, kind: 'ko', amount: 0 });
}

function strikeDamage(b: Battle, h: Hero, me: Fighter, foe: Foe, extra = 0): { amount: number; crit: boolean } {
  const die = rollPower(b, h);
  const anthem = b.anthem && b.anthem.by !== h.id ? b.anthem.power : 0;
  return { amount: h.stats.attack + die.total + extra + anthem + (b.round === 1 ? h.mods.opener : 0) + (foe.hp > me.hp ? h.mods.giant : 0), crit: die.crit };
}

/** Why a hero can't make a move right now, or null if they can. */
export function blocked(b: Battle, h: Hero, move: 'strike' | 'skill'): string | null {
  const me = b.fighters.find((f) => f.id === h.id);
  if (b.outcome) return 'The fight is over';
  if (!me || me.hp <= 0) return 'Knocked out';
  if (me.acted) return 'Already acted this round';
  if (b.stars < (move === 'strike' ? h.stats.cost : h.cls.skill.cost)) return 'Not enough stars';
  if (move === 'skill' && h.cls.id === 'barbarian' && me.hp <= 3) return 'Too hurt to rage';
  return null;
}

export function act(battle: Battle, heroes: HeroMap, heroId: string, move: 'strike' | 'skill', foeKey?: string): Battle {
  const h = heroes.get(heroId);
  if (!h || blocked(battle, h, move)) return battle;
  const b = structuredClone(battle);
  const me = b.fighters.find((f) => f.id === heroId)!;
  const foe = b.foes.find((f) => f.key === foeKey && f.hp > 0) ?? null;
  const needsFoe = move === 'strike' || h.cls.skill.aim === 'foe';
  if (needsFoe && !foe) return battle;
  const hits: Hit[] = [];
  const p = h.skillPower;
  let text: string;

  if (move === 'strike') {
    const d = strikeDamage(b, h, me, foe!);
    wound(foe!, d.amount, d.crit, hits);
    text = `${h.name} hits ${FOES[foe!.kind].name} for ${d.amount}${d.crit ? ' with a critical hit' : ''}.`;
    b.stars -= h.stats.cost;
  } else {
    const name = h.cls.skill.name;
    switch (h.cls.id) {
      case 'warlord': {
        const live = b.foes.filter((f) => f.hp > 0);
        live.forEach((f) => wound(f, p, false, hits));
        text = `${h.name} uses ${name} and hits ${live.length} ${live.length === 1 ? 'govlin' : 'govlins'} for ${p}.`;
        break;
      }
      case 'barbarian': {
        const d = strikeDamage(b, h, me, foe!, p);
        wound(foe!, d.amount, d.crit, hits);
        me.hp -= 3;
        hits.push({ on: me.id, kind: 'hurt', amount: 3 });
        text = `${h.name} flies into a Rage and hits ${FOES[foe!.kind].name} for ${d.amount}.`;
        break;
      }
      case 'knight':
        for (const f of alive(b)) {
          f.guard += p;
          hits.push({ on: f.id, kind: 'guard', amount: p });
        }
        text = `${h.name} raises a Shield Wall. Everyone gains ${p} guard.`;
        break;
      case 'bard':
        b.anthem = { power: (b.anthem?.power ?? 0) + p, by: h.id };
        text = `${h.name} starts an Anthem. Other heroes strike for +${p} this round.`;
        break;
      case 'paladin': {
        const hurt = alive(b).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
        const amount = Math.min(p, hurt.maxHp - hurt.hp);
        hurt.hp += amount;
        hits.push({ on: hurt.id, kind: 'heal', amount });
        text = `${h.name} heals ${heroes.get(hurt.id)?.name ?? 'a hero'} for ${amount}.`;
        break;
      }
      case 'ranger': {
        wound(foe!, p, false, hits);
        foe!.snared = true;
        const king = FOES[foe!.kind].trait === 'king';
        foe!.intent = king && foe!.intent.kind === 'bite' ? { ...foe!.intent, damage: Math.ceil(foe!.intent.damage / 2) } : king ? foe!.intent : { kind: 'snared', target: null, damage: 0 };
        text = `${h.name} snares ${FOES[foe!.kind].name}.`;
        break;
      }
      case 'rogue': {
        const d = strikeDamage(b, h, me, foe!, p);
        const amount = foe!.hp < foe!.maxHp ? d.amount * 2 : d.amount;
        wound(foe!, amount, d.crit || amount > d.amount, hits);
        text = `${h.name} backstabs ${FOES[foe!.kind].name} for ${amount}.`;
        break;
      }
      case 'wanderer': {
        const amount = roller(b).die(12) + p;
        wound(foe!, amount, false, hits);
        text = `${h.name} swings wildly and hits ${FOES[foe!.kind].name} for ${amount}.`;
        break;
      }
    }
    b.stars -= h.cls.skill.cost;
  }
  me.acted = true;
  if (b.foes.every((f) => f.hp <= 0)) b.outcome = 'won';
  b.last = { n: battle.last.n + 1, text, hits };
  return b;
}

function bitten(b: Battle, heroes: HeroMap, f: Fighter, foe: Foe, damage: number, hits: Hit[]): number {
  const h = heroes.get(f.id)!;
  const through = Math.max(0, damage - h.mods.armor);
  const soaked = Math.min(f.guard, through);
  f.guard -= soaked;
  const lost = Math.min(f.hp, through - soaked);
  f.hp -= lost;
  hits.push(lost > 0 ? { on: f.id, kind: 'hurt', amount: lost } : { on: f.id, kind: 'guard', amount: 0 });
  if (h.mods.thorns > 0 && foe.hp > 0) wound(foe, h.mods.thorns, false, hits);
  if (f.hp <= 0) {
    if (h.mods.revive > 0 && !f.revived) {
      f.revived = true;
      f.hp = Math.min(f.maxHp, h.mods.revive);
      hits.push({ on: f.id, kind: 'up', amount: f.hp });
    } else hits.push({ on: f.id, kind: 'ko', amount: 0 });
  }
  return lost;
}

/** Heroes who didn't act raise their guard, then every govlin takes its turn and a new round begins. */
export function endRound(battle: Battle, heroes: HeroMap): Battle {
  if (battle.outcome) return battle;
  const b = structuredClone(battle);
  const hits: Hit[] = [];
  for (const f of alive(b)) if (!f.acted) f.guard += heroes.get(f.id)!.stats.guard;
  let lost = 0;
  const called: FoeKind[] = [];
  for (const foe of b.foes) {
    if (foe.hp <= 0) continue;
    const { kind, target, damage } = foe.intent;
    if (kind === 'spread') for (const f of alive(b)) lost += bitten(b, heroes, f, foe, damage, hits);
    if (kind === 'bite') {
      const f = b.fighters.find((x) => x.id === target && x.hp > 0) ?? alive(b)[0];
      if (f) lost += bitten(b, heroes, f, foe, damage, hits);
    }
    if (kind === 'call' && MINION[foe.kind]) called.push(MINION[foe.kind]!);
    foe.age++;
    foe.snared = false;
  }
  called.forEach((k, i) => b.foes.push(makeFoe(k, 100 * b.round + i, b.scale)));
  const text = `${lost > 0 ? `The govlins take ${lost} HP.` : 'Not a scratch.'}${called.length ? ` ${FOES[called[0]].name} joins the fight.` : ''}`;
  if (alive(b).length === 0) b.outcome = 'lost';
  else if (b.foes.every((f) => f.hp <= 0)) b.outcome = 'won';
  b.round++;
  b.stars = b.maxStars;
  b.anthem = null;
  for (const f of b.fighters) {
    f.acted = false;
    f.guard = 0;
  }
  if (!b.outcome) plan(b);
  b.last = { n: battle.last.n + 1, text, hits };
  return b;
}
