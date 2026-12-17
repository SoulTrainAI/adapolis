import type { Mods } from './mods';

/**
 * Fantasy classes. Each is an existing DRep Class (who backs them, see
 * cards/classes.ts) under its adventuring name, so a card means the same thing
 * in both games.
 */
export type ClassId = 'warlord' | 'barbarian' | 'knight' | 'bard' | 'paladin' | 'ranger' | 'rogue' | 'wanderer';

export interface SkillDef {
  name: string;
  cost: number;
  /** Whether the player picks a foe. */
  aim: 'foe' | 'none';
  text: (power: number) => string;
}

export interface PathDef {
  id: string;
  name: string;
  /** The name once ascended. */
  ascended: string;
  blurb: string;
  mods: Mods;
  /** Added on top of `mods` at ascension. */
  ascendedMods: Mods;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  /** The ADApolis DRep Class it comes from; null for DReps with no delegators yet. */
  from: string | null;
  blurb: string;
  skill: SkillDef;
  paths: [PathDef, PathDef];
}

export const CLASSES: Record<ClassId, ClassDef> = {
  warlord: {
    id: 'warlord', name: 'Warlord', from: 'whale_watcher', blurb: 'Backed by whales. Hits the whole swarm at once.',
    skill: { name: 'Sweep', cost: 2, aim: 'none', text: (p) => `Hit every govlin for ${p}` },
    paths: [
      { id: 'tidecaller', name: 'Tidecaller', ascended: 'Lord of Tides', blurb: 'Bigger sweeps.', mods: { skill: 3 }, ascendedMods: { skill: 3, armor: 1 } },
      { id: 'kingmaker', name: 'Kingmaker', ascended: 'High King', blurb: 'Leads from the front so others can act.', mods: { stars: 1 }, ascendedMods: { hp: 10, attack: 2 } },
    ],
  },
  barbarian: {
    id: 'barbarian', name: 'Barbarian', from: 'heavy_weight', blurb: 'Big wallets, big swings.',
    skill: { name: 'Rage', cost: 3, aim: 'foe', text: (p) => `A wild strike with +${p} damage. Costs them 3 HP` },
    paths: [
      { id: 'breaker', name: 'Vaultbreaker', ascended: 'Titan', blurb: 'More critical hits.', mods: { crit: 2 }, ascendedMods: { attack: 3 } },
      { id: 'ironhide', name: 'Ironhide', ascended: 'Mountain', blurb: 'Very hard to bring down.', mods: { hp: 12, armor: 1 }, ascendedMods: { armor: 1, thorns: 3 } },
    ],
  },
  knight: {
    id: 'knight', name: 'Knight', from: 'power_player', blurb: 'Well funded and well armored.',
    skill: { name: 'Shield Wall', cost: 2, aim: 'none', text: (p) => `Everyone gains ${p} guard this round` },
    paths: [
      { id: 'sentinel', name: 'Sentinel', ascended: 'Eternal Guard', blurb: 'Thicker shield walls.', mods: { skill: 2 }, ascendedMods: { skill: 2, shield: 4 } },
      { id: 'crusader', name: 'Crusader', ascended: 'Dragonslayer', blurb: 'Trades the shield for a bigger sword.', mods: { attack: 3 }, ascendedMods: { giant: 4 } },
    ],
  },
  bard: {
    id: 'bard', name: 'Bard', from: 'influencer', blurb: 'Moves a crowd and makes everyone braver.',
    skill: { name: 'Anthem', cost: 1, aim: 'none', text: (p) => `Every other hero strikes for +${p} this round` },
    paths: [
      { id: 'skald', name: 'Skald', ascended: 'Voice of Legends', blurb: 'Louder anthems.', mods: { skill: 2 }, ascendedMods: { skill: 1, attack: 2 } },
      { id: 'trickster', name: 'Trickster', ascended: 'Fortune’s Favorite', blurb: 'Talks their way past trouble.', mods: { luck: 3, attack: 1 }, ascendedMods: { luck: 2, xp: 20 } },
    ],
  },
  paladin: {
    id: 'paladin', name: 'Paladin', from: 'peoples_hero', blurb: 'Carried by everyday holders. Carries them back.',
    skill: { name: 'Lay on Hands', cost: 2, aim: 'none', text: (p) => `Heal the most hurt hero for ${p}` },
    paths: [
      { id: 'healer', name: 'Lightkeeper', ascended: 'Saint of the Realm', blurb: 'Stronger healing.', mods: { skill: 4 }, ascendedMods: { skill: 3, mend: 3 } },
      { id: 'avenger', name: 'Avenger', ascended: 'Judgement', blurb: 'Heals less, hits more.', mods: { attack: 2, hp: 6 }, ascendedMods: { attack: 2, revive: 15 } },
    ],
  },
  ranger: {
    id: 'ranger', name: 'Ranger', from: 'freedom_fighter', blurb: 'A movement of small wallets that knows the woods.',
    skill: { name: 'Snare', cost: 1, aim: 'foe', text: (p) => `Deal ${p} and cancel that govlin’s next attack. Kings only bite half as hard` },
    paths: [
      { id: 'trapper', name: 'Trapper', ascended: 'Warden of the Wilds', blurb: 'Snares that hurt.', mods: { skill: 3 }, ascendedMods: { skill: 3, guard: 2 } },
      { id: 'scout', name: 'Scout', ascended: 'First Arrow', blurb: 'Always shoots first.', mods: { opener: 4 }, ascendedMods: { opener: 2, crit: 2 } },
    ],
  },
  rogue: {
    id: 'rogue', name: 'Rogue', from: 'rabble_rouser', blurb: 'The smallest wallets and the sharpest knives.',
    skill: { name: 'Backstab', cost: 2, aim: 'foe', text: (p) => `Strike for +${p}, doubled if the govlin is already hurt` },
    paths: [
      { id: 'shadow', name: 'Shadow', ascended: 'Nightblade', blurb: 'Deadlier backstabs.', mods: { skill: 3 }, ascendedMods: { skill: 2, crit: 1 } },
      { id: 'burglar', name: 'Burglar', ascended: 'Master Thief', blurb: 'Good with locks, better with luck.', mods: { luck: 3, opener: 2 }, ascendedMods: { luck: 2, attack: 2 } },
    ],
  },
  wanderer: {
    id: 'wanderer', name: 'Wanderer', from: null, blurb: 'No backers yet. Nothing to lose.',
    skill: { name: 'Wild Swing', cost: 1, aim: 'foe', text: (p) => `Roll a d12 and add ${p}` },
    paths: [
      { id: 'drifter', name: 'Drifter', ascended: 'Walker of Worlds', blurb: 'Learns fast.', mods: { xp: 30, skill: 1 }, ascendedMods: { skill: 3 } },
      { id: 'hermit', name: 'Hermit', ascended: 'Oracle', blurb: 'Wise, and hard to surprise.', mods: { luck: 2, shield: 3 }, ascendedMods: { minRoll: 2, mend: 3 } },
    ],
  },
};

export const CLASS_LIST = Object.values(CLASSES);

export function classOf(drepClass: string | null | undefined): ClassDef {
  return CLASS_LIST.find((c) => c.from !== null && c.from === drepClass) ?? CLASSES.wanderer;
}

export const PATH_LEVEL = 5;
export const ASCEND_LEVEL = 10;
/** Real votes a hero must land on real bosses before they can ascend. */
export const ASCEND_HITS = 3;
export const MAX_LEVEL = 12;
