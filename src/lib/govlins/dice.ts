/** Seeded dice. The generator's whole state is one number, so a fight can be saved, replayed and tested. */

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Next random number in [0, 1) and the state to carry on from (mulberry32). */
export function next(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a >>> 0];
}

/** Dice for code that mutates its own working copy: reads and advances `holder.rng`. */
export function roller(holder: { rng: number }) {
  const unit = () => {
    const [v, s] = next(holder.rng);
    holder.rng = s;
    return v;
  };
  return {
    unit,
    die: (sides: number) => 1 + Math.floor(unit() * sides),
    pick: <T>(list: readonly T[]): T => list[Math.floor(unit() * list.length)],
  };
}
