/** What badges, paths and items change about a hero. Every field adds up; nothing multiplies. */
export interface Mods {
  /** Added to every strike. */
  attack?: number;
  /** Maximum hit points. */
  hp?: number;
  /** Extra guard when resting. */
  guard?: number;
  /** Guard at the start of every fight. */
  shield?: number;
  /** Taken off every bite. */
  armor?: number;
  /** Extra damage in round 1. */
  opener?: number;
  /** The power die never rolls below this. */
  minRoll?: number;
  /** How many of the die's top faces are critical hits (damage die rolls twice). */
  crit?: number;
  /** HP healed after every won fight. */
  mend?: number;
  /** Added to the class skill. */
  skill?: number;
  /** Damage dealt back to a govlin that bites. */
  thorns?: number;
  /** Added to d20 checks. */
  luck?: number;
  /** Extra XP, in percent. */
  xp?: number;
  /** Extra stars a turn for the whole party. */
  stars?: number;
  /** Stands back up once per quest with this many HP. */
  revive?: number;
  /** Extra damage against a foe with more HP left than this hero. */
  giant?: number;
}

export const MOD_KEYS: Array<keyof Mods> = [
  'attack', 'hp', 'guard', 'shield', 'armor', 'opener', 'minRoll', 'crit', 'mend', 'skill', 'thorns', 'luck', 'xp', 'stars', 'revive', 'giant',
];

export function addMods(list: Array<Mods | null | undefined>): Required<Mods> {
  const out = Object.fromEntries(MOD_KEYS.map((k) => [k, 0])) as Required<Mods>;
  for (const m of list) if (m) for (const k of MOD_KEYS) out[k] += m[k] ?? 0;
  return out;
}

const TEXT: Record<keyof Mods, (n: number) => string> = {
  attack: (n) => `+${n} strike damage`,
  hp: (n) => `+${n} HP`,
  guard: (n) => `+${n} guard when resting`,
  shield: (n) => `starts each fight with ${n} guard`,
  armor: (n) => `bites do ${n} less`,
  opener: (n) => `+${n} damage in round 1`,
  minRoll: (n) => `power die never rolls below ${n}`,
  crit: (n) => (n === 1 ? 'critical hit on the top roll' : `critical hit on the top ${n} rolls`),
  mend: (n) => `heals ${n} HP after a won fight`,
  skill: (n) => `+${n} to their skill`,
  thorns: (n) => `biters take ${n} damage`,
  luck: (n) => `+${n} on d20 checks`,
  xp: (n) => `+${n}% XP`,
  stars: (n) => `+${n} star a turn for the party`,
  revive: (n) => `gets back up once per quest with ${n} HP`,
  giant: (n) => `+${n} damage to foes with more HP than them`,
};

export function describeMods(m: Mods): string {
  const parts = MOD_KEYS.filter((k) => (m[k] ?? 0) > 0).map((k) => TEXT[k](m[k]!));
  const s = parts.join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
