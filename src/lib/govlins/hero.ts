import type { CardSummary } from '@/lib/cards/types';
import { ASCEND_HITS, ASCEND_LEVEL, MAX_LEVEL, PATH_LEVEL, classOf, type ClassDef, type PathDef } from './classes';
import { addMods, type Mods } from './mods';
import { itemMods } from './items';
import { heldBy, type Save } from './save';

/**
 * Turns a DRep card into a hero. Base stats are the card's public stats and
 * nothing else. None of them looks at which way a DRep voted (Cardinal Rule).
 */

export interface HeroStats {
  /** Strike damage before the die. From ADA delegated. */
  attack: number;
  /** Power die: d4, d6, d8, d10 or d12. From ADA delegated. */
  die: number;
  /** Stars a strike costs. Stronger heroes cost more, so small DReps hold their own. */
  cost: number;
  /** From career votes. */
  hp: number;
  /** Guard gained by resting. From participation. */
  guard: number;
  /** Strength of the class skill. From the number of delegators. */
  charisma: number;
}

/** D&D-style ability modifiers for d20 checks, 0 to +5. */
export interface Checks {
  might: number;
  charm: number;
  grit: number;
  wisdom: number;
}
export type CheckId = keyof Checks;

export const CHECK_LABELS: Record<CheckId, { label: string; from: string }> = {
  might: { label: 'Might', from: 'Power: ADA delegated to them' },
  charm: { label: 'Charm', from: 'Charisma: how many people delegate to them' },
  grit: { label: 'Grit', from: 'Stamina: share of actions they voted on' },
  wisdom: { label: 'Wisdom', from: 'Share of their votes they explained' },
};

export interface Hero {
  id: string;
  name: string;
  card: CardSummary;
  cls: ClassDef;
  path: PathDef | null;
  ascended: boolean;
  /** "Bard", then their path's name, then its ascended name. */
  title: string;
  level: number;
  xp: number;
  xpInto: number;
  xpNeed: number | null;
  hits: number;
  base: HeroStats;
  stats: HeroStats;
  skillPower: number;
  checks: Checks;
  mods: Required<Mods>;
  /** Stars this hero takes from the party budget: none if the player holds their card. */
  starCost: number;
  /** The player holds this DRep's ADApolis card. */
  held: boolean;
  canChoosePath: boolean;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const log10 = (n: number) => Math.log10(Math.max(1, n));

export function shortName(c: Pick<CardSummary, 'name' | 'drep_id'>): string {
  return c.name ?? `${c.drep_id.slice(0, 9)}…${c.drep_id.slice(-4)}`;
}

export function baseStats(c: CardSummary): HeroStats {
  const attack = Math.round(clamp(3 + 1.6 * (log10(c.ada) - 4), 3, 10));
  return {
    attack,
    die: attack <= 4 ? 4 : attack <= 6 ? 6 : attack <= 8 ? 8 : attack === 9 ? 10 : 12,
    cost: attack <= 5 ? 1 : attack <= 8 ? 2 : 3,
    hp: 20 + Math.round(c.lifetime.votes / 5),
    guard: 1 + Math.round(clamp(c.participation ?? 0, 0, 1) * 3),
    charisma: Math.round(clamp(1 + 1.5 * log10(c.delegators + 1), 1, 7)),
  };
}

export function checksFor(c: CardSummary): Checks {
  const b = baseStats(c);
  return {
    might: clamp(Math.round((b.attack - 3) * 0.7), 0, 5),
    charm: clamp(b.charisma - 2, 0, 5),
    grit: Math.round(clamp(c.participation ?? 0, 0, 1) * 5),
    wisdom: Math.round(clamp(c.lifetime.rationale_rate ?? 0, 0, 1) * 5),
  };
}

/** What a card's earned badges do in a fight. Bronze, Silver and Gold add one step each. */
export const BADGE_MODS: Record<string, { text: string; mods: (tier: number) => Mods }> = {
  early_bird: { text: 'Strikes harder in round 1', mods: (t) => ({ opener: t * 2 }) },
  scholar: { text: 'Never rolls the lowest numbers', mods: (t) => ({ minRoll: t === 3 ? 3 : 2, luck: t }) },
  ironclad: { text: 'Takes less from every bite', mods: (t) => ({ armor: t }) },
  on_fire: { text: 'Lands critical hits', mods: (t) => ({ crit: Math.min(2, t) }) },
  workhorse: { text: 'Extra HP', mods: (t) => ({ hp: t * 3 }) },
  veteran: { text: 'Patches up after fights', mods: (t) => ({ mend: t }) },
  underdog: { text: 'Hits bigger foes harder', mods: () => ({ giant: 3 }) },
  rookie: { text: 'Learns faster', mods: () => ({ xp: 25 }) },
  identified: { text: 'Starts every fight with guard up', mods: () => ({ shield: 2 }) },
};

/** XP to go from `level` to the next. */
export function xpForLevel(level: number): number {
  return 50 + 25 * (level - 1);
}

export function levelFor(xp: number): { level: number; into: number; need: number | null } {
  let level = 1;
  let into = Math.max(0, Math.floor(xp));
  while (level < MAX_LEVEL && into >= xpForLevel(level)) {
    into -= xpForLevel(level);
    level++;
  }
  return level === MAX_LEVEL ? { level, into: 0, need: null } : { level, into, need: xpForLevel(level) };
}

export function buildHero(card: CardSummary, save: Save, held = false): Hero {
  const progress = save.heroes[card.drep_id];
  const { level, into, need } = levelFor(progress?.xp ?? 0);
  const cls = classOf(card.drep_class?.id);
  const path = level >= PATH_LEVEL ? cls.paths.find((p) => p.id === progress?.path) ?? null : null;
  const hits = progress?.hits.length ?? 0;
  const ascended = path !== null && level >= ASCEND_LEVEL && hits >= ASCEND_HITS;
  const badges = card.abilities.map((a) => BADGE_MODS[a.id]?.mods(a.tier ?? 1));
  const items = heldBy(save, card.drep_id).map((h) => itemMods(h.item, h.rank));
  const mods = addMods([...badges, path?.mods, ascended ? path?.ascendedMods : null, ...items]);
  const base = baseStats(card);
  return {
    id: card.drep_id,
    name: shortName(card),
    card,
    cls,
    path,
    ascended,
    title: path ? (ascended ? path.ascended : path.name) : cls.name,
    level,
    xp: progress?.xp ?? 0,
    xpInto: into,
    xpNeed: need,
    hits,
    base,
    stats: {
      ...base,
      attack: base.attack + mods.attack + Math.floor((level - 1) / 3),
      hp: base.hp + mods.hp + (level - 1) * 2,
      guard: base.guard + mods.guard,
    },
    skillPower: skillPower(cls.id, base, mods.skill + Math.floor((level - 1) / 3)),
    checks: checksFor(card),
    mods,
    starCost: held ? 0 : card.draft_cost ?? 1,
    held,
    canChoosePath: level >= PATH_LEVEL && path === null,
  };
}

function skillPower(cls: ClassDef['id'], b: HeroStats, bonus: number): number {
  switch (cls) {
    case 'warlord':
      return Math.ceil(b.charisma / 2) + 5 + bonus;
    case 'barbarian':
      return b.charisma + 2 + bonus;
    case 'knight':
      return Math.ceil(b.charisma / 2) + 4 + bonus;
    case 'bard':
      return Math.ceil(b.charisma / 2) + 2 + bonus;
    case 'paladin':
      return b.charisma + 9 + bonus;
    case 'ranger':
      return b.charisma + 1 + bonus;
    case 'rogue':
      return b.charisma + bonus;
    case 'wanderer':
      return b.charisma + bonus;
  }
}
