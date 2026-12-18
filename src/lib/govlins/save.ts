import { z } from 'zod';
import { MAX_RANK, itemById, type Item } from './items';

/**
 * A player's Govlins progress. Kept in their browser: nothing here is sent to
 * ADApolis, earns points or wins prizes. Heroes are keyed by DRep ID, so the
 * same DRep keeps their level, path and gear whenever they rejoin the party.
 */

const HeroProgress = z.object({
  xp: z.number().min(0).default(0),
  path: z.string().nullable().default(null),
  /** Governance actions this hero helped to beat by really voting. */
  hits: z.array(z.string()).default([]),
});

const OwnedItem = z.object({
  rank: z.number().int().min(1).max(MAX_RANK).default(1),
  holder: z.string().nullable().default(null),
});

export const SaveSchema = z.object({
  v: z.literal(1),
  party: z.array(z.string()).max(5).default([]),
  heroes: z.record(z.string(), HeroProgress).default({}),
  items: z.record(z.string(), OwnedItem).default({}),
  /** Bosses whose chest has been opened. */
  looted: z.array(z.string()).default([]),
  clears: z.record(z.string(), z.number()).default({}),
  /** Deepest floor reached in the endless quest. */
  depth: z.number().default(0),
  /** When this copy last changed (ms), so merging knows which party and gear setup is newer. */
  saved_at: z.number().default(0),
});

export type Save = z.infer<typeof SaveSchema>;

export const EMPTY_SAVE: Save = { v: 1, party: [], heroes: {}, items: {}, looted: [], clears: {}, depth: 0, saved_at: 0 };

/** A saved game, or a fresh one if it's missing or unreadable. */
export function parseSave(raw: string | null): Save {
  if (!raw) return EMPTY_SAVE;
  try {
    const parsed = SaveSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : EMPTY_SAVE;
  } catch {
    return EMPTY_SAVE;
  }
}

export function heldBy(save: Save, heroId: string): Array<{ item: Item; rank: number }> {
  return Object.entries(save.items).flatMap(([id, owned]) => {
    const item = owned.holder === heroId ? itemById(id) : null;
    return item ? [{ item, rank: owned.rank }] : [];
  });
}

/** Adds an item, or improves the one already owned. */
export function gainItem(save: Save, id: string): Save {
  if (!itemById(id)) return save;
  const owned = save.items[id];
  return { ...save, items: { ...save.items, [id]: owned ? { ...owned, rank: Math.min(MAX_RANK, owned.rank + 1) } : { rank: 1, holder: null } } };
}

/** Gives an item to a hero, taking back whatever they held in that slot; null puts it away. */
export function equip(save: Save, id: string, heroId: string | null): Save {
  const item = itemById(id);
  if (!item || !save.items[id]) return save;
  const items = { ...save.items };
  if (heroId !== null)
    for (const held of heldBy(save, heroId)) if (held.item.slot === item.slot) items[held.item.id] = { ...items[held.item.id], holder: null };
  items[id] = { ...items[id], holder: heroId };
  return { ...save, items };
}

const progress = (save: Save, id: string) => save.heroes[id] ?? { xp: 0, path: null, hits: [] };

/** `xpFor` gives each hero's XP, so bonuses can differ between them. */
export function gainXp(save: Save, xpFor: Record<string, number>): Save {
  const heroes = { ...save.heroes };
  for (const [id, xp] of Object.entries(xpFor)) heroes[id] = { ...progress(save, id), xp: progress(save, id).xp + Math.round(xp) };
  return { ...save, heroes };
}

export function choosePath(save: Save, heroId: string, path: string | null): Save {
  return { ...save, heroes: { ...save.heroes, [heroId]: { ...progress(save, heroId), path } } };
}

/** Opens a beaten boss's chest, once. */
export function lootBoss(save: Save, bossId: string, itemId: string, xpFor: Record<string, number>): Save {
  if (save.looted.includes(bossId)) return save;
  const next = gainItem(gainXp(save, xpFor), itemId);
  const heroes = { ...next.heroes };
  for (const id of Object.keys(xpFor)) if (!heroes[id].hits.includes(bossId)) heroes[id] = { ...heroes[id], hits: [...heroes[id].hits, bossId] };
  return { ...next, heroes, looted: [...save.looted, bossId] };
}

/**
 * Combines two copies of a save (this browser's and the wallet's) without losing
 * progress: the most XP, every item at its best rank, every boss and quest
 * cleared. The party and who holds what come from the newer copy.
 */
export function mergeSaves(a: Save, b: Save): Save {
  const [newer, older] = a.saved_at >= b.saved_at ? [a, b] : [b, a];
  const heroes: Save['heroes'] = {};
  for (const id of Array.from(new Set([...Object.keys(older.heroes), ...Object.keys(newer.heroes)]))) {
    const n = newer.heroes[id];
    const o = older.heroes[id];
    heroes[id] = {
      xp: Math.max(n?.xp ?? 0, o?.xp ?? 0),
      path: n?.path ?? o?.path ?? null,
      hits: Array.from(new Set([...(n?.hits ?? []), ...(o?.hits ?? [])])),
    };
  }
  const items: Save['items'] = {};
  for (const id of Array.from(new Set([...Object.keys(older.items), ...Object.keys(newer.items)]))) {
    const n = newer.items[id];
    const o = older.items[id];
    items[id] = { rank: Math.max(n?.rank ?? 1, o?.rank ?? 1), holder: n ? n.holder : null };
  }
  const clears: Save['clears'] = { ...older.clears };
  for (const [q, n] of Object.entries(newer.clears)) clears[q] = Math.max(n, clears[q] ?? 0);
  return {
    v: 1,
    party: newer.party,
    heroes,
    items,
    looted: Array.from(new Set([...newer.looted, ...older.looted])),
    clears,
    depth: Math.max(newer.depth, older.depth),
    saved_at: newer.saved_at,
  };
}
