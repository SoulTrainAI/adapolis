import { POINT_RULES } from '@/lib/season/points';
import { hashSeed, next } from './dice';
import type { BeastId } from './beasts';
import type { Hero } from './hero';

/** A DRep's vote on an action, reduced to how they did the job. Which way they voted is never sent. */
export interface BossVote {
  early: boolean;
  /** Season points their rationale earned (0, 2, 5 or 8). */
  quality: number;
}

export interface Boss {
  proposal_id: string;
  title: string;
  action_type: string;
  beast: BeastId;
  /** Last epoch DReps can vote. */
  ends_epoch: number | null;
  open: boolean;
  votes: Record<string, BossVote>;
}

export interface BossPayload {
  current_epoch: number;
  bosses: Boss[];
}

export interface Blow {
  hero: Hero;
  /** Null when the hero hasn't voted. */
  vote: BossVote | null;
  roll: number;
  level: number;
  damage: number;
}

export interface Raid {
  hp: number;
  left: number;
  blows: Blow[];
  state: 'standing' | 'slain' | 'escaped';
}

/** About three of five heroes voting well brings a boss down. */
const HP_PER_HERO = 11;
/** Small parties still face a real boss. */
const MIN_PARTY = 3;

/**
 * The party against one governance action. A real vote always lands: 10, plus
 * 5 if early, plus the rationale's season points, plus level. The power die is
 * seeded by DRep and action, so it can't be re-rolled and everyone sees the
 * same number.
 */
export function raid(boss: Boss, party: Hero[]): Raid {
  const hp = HP_PER_HERO * Math.max(MIN_PARTY, party.length);
  const blows = party.map((hero): Blow => {
    const vote = boss.votes[hero.id] ?? null;
    if (!vote) return { hero, vote, roll: 0, level: 0, damage: 0 };
    const roll = 1 + Math.floor(next(hashSeed(`${hero.id}|${boss.proposal_id}`))[0] * hero.base.die);
    const level = Math.floor(hero.level / 2);
    return { hero, vote, roll, level, damage: POINT_RULES.vote + (vote.early ? POINT_RULES.early : 0) + vote.quality + roll + level };
  });
  const left = Math.max(0, hp - blows.reduce((s, b) => s + b.damage, 0));
  return { hp, left, blows, state: left === 0 && party.length > 0 ? 'slain' : boss.open ? 'standing' : 'escaped' };
}

export const BOSS_XP = 45;

export function bossXp(r: Raid): Record<string, number> {
  return Object.fromEntries(r.blows.filter((b) => b.vote).map((b) => [b.hero.id, BOSS_XP * (1 + b.hero.mods.xp / 100)]));
}
