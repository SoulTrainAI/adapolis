import type { BeastId } from './beasts';
import type { Mods } from './mods';

export type Slot = 'weapon' | 'armor' | 'charm';
export type Rarity = 'common' | 'rare' | 'epic' | 'relic';

export interface Item {
  id: string;
  name: string;
  slot: Slot;
  rarity: Rarity;
  flavor: string;
  mods: Mods;
  /** Relics only come from one kind of real governance action. */
  beast?: BeastId;
}

export const SLOTS: Slot[] = ['weapon', 'armor', 'charm'];
export const SLOT_LABELS: Record<Slot, string> = { weapon: 'Weapon', armor: 'Armor', charm: 'Charm' };
export const MAX_RANK = 3;

export const ITEMS: Item[] = [
  { id: 'block_hammer', name: 'Block Hammer', slot: 'weapon', rarity: 'common', flavor: 'Lands every 20 seconds or so.', mods: { attack: 1 } },
  { id: 'quill', name: 'Quill of Rationale', slot: 'weapon', rarity: 'common', flavor: 'Mightier than most swords, provided you use it.', mods: { minRoll: 2 } },
  { id: 'slingshot', name: 'Memo Slingshot', slot: 'weapon', rarity: 'common', flavor: 'Get to the point quickly.', mods: { opener: 3 } },
  { id: 'gavel', name: 'Gavel of Order', slot: 'weapon', rarity: 'rare', flavor: 'The room goes quiet.', mods: { attack: 2 } },
  { id: 'forked_spear', name: 'Forked Spear', slot: 'weapon', rarity: 'rare', flavor: 'Hard forked, to be precise.', mods: { crit: 2 } },
  { id: 'megaphone', name: 'Brass Megaphone', slot: 'weapon', rarity: 'rare', flavor: 'For saying it louder for those in the back.', mods: { skill: 2 } },
  { id: 'genesis_blade', name: 'Genesis Blade', slot: 'weapon', rarity: 'epic', flavor: 'Forged in the very first block.', mods: { attack: 3, crit: 1 } },
  { id: 'mempool_vest', name: 'Mempool Vest', slot: 'armor', rarity: 'common', flavor: 'Many pockets. All pending.', mods: { hp: 5 } },
  { id: 'paper_shield', name: 'Whitepaper Shield', slot: 'armor', rarity: 'common', flavor: 'Nobody has ever got through all of it.', mods: { shield: 3 } },
  { id: 'cold_wallet', name: 'Cold Wallet Mail', slot: 'armor', rarity: 'rare', flavor: 'Chilly, but nothing gets in.', mods: { armor: 1, hp: 3 } },
  { id: 'cloak', name: 'Cloak of Quorum', slot: 'armor', rarity: 'rare', flavor: 'Only works when enough people show up.', mods: { guard: 3 } },
  { id: 'spiked_ledger', name: 'Spiked Ledger', slot: 'armor', rarity: 'rare', flavor: 'Immutable, and very pointy.', mods: { thorns: 3 } },
  { id: 'node_plate', name: 'Full Node Plate', slot: 'armor', rarity: 'epic', flavor: 'Heavy. Always in sync.', mods: { hp: 8, armor: 1 } },
  { id: 'lucky_ada', name: 'Lucky ADA', slot: 'charm', rarity: 'common', flavor: 'Heads you act, tails you act.', mods: { luck: 2 } },
  { id: 'snack', name: 'Half-Eaten Vote', slot: 'charm', rarity: 'common', flavor: 'You got it back. Mostly.', mods: { mend: 2 } },
  { id: 'lantern', name: 'Dawn Lantern', slot: 'charm', rarity: 'rare', flavor: 'Early light for early voters.', mods: { opener: 4, luck: 1 } },
  { id: 'almanac', name: 'Epoch Almanac', slot: 'charm', rarity: 'rare', flavor: 'Five days at a time, you learn a lot.', mods: { xp: 20 } },
  { id: 'alarm', name: 'Alarm of Last Call', slot: 'charm', rarity: 'epic', flavor: 'Govlins hate this one sound.', mods: { stars: 1 } },

  { id: 'hoard_coin', name: 'Coin from the Hoard', slot: 'charm', rarity: 'relic', beast: 'dragon', flavor: 'The dragon is still counting.', mods: { stars: 1, hp: 4 } },
  { id: 'riddle_stone', name: 'Riddle Stone', slot: 'charm', rarity: 'relic', beast: 'sphinx', flavor: 'It answers questions with questions.', mods: { luck: 4, xp: 15 } },
  { id: 'hydra_fang', name: 'Hydra Fang', slot: 'weapon', rarity: 'relic', beast: 'hydra', flavor: 'Cut one head off and two chains grow back.', mods: { attack: 3, thorns: 3 } },
  { id: 'golem_heart', name: 'Golem Heart', slot: 'armor', rarity: 'relic', beast: 'golem', flavor: 'Every parameter exactly where it should be.', mods: { armor: 2, hp: 8 } },
  { id: 'third_collar', name: 'The Third Collar', slot: 'armor', rarity: 'relic', beast: 'cerberus', flavor: 'Good dogs, all of them.', mods: { shield: 6, guard: 2 } },
  { id: 'phoenix_feather', name: 'Phoenix Feather', slot: 'charm', rarity: 'relic', beast: 'phoenix', flavor: 'We, the people, get back up.', mods: { revive: 20, mend: 2 } },
  { id: 'kraken_ink', name: 'Kraken Ink', slot: 'weapon', rarity: 'relic', beast: 'kraken', flavor: 'Signs things that cannot be unsigned.', mods: { attack: 2, skill: 3 } },
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

export function itemById(id: string): Item | null {
  return BY_ID.get(id) ?? null;
}

/** Finding a second and third copy improves the item: one more point of its main effect each time. */
export function itemMods(item: Item, rank: number): Mods {
  const out: Mods = { ...item.mods };
  const extra = Math.min(MAX_RANK, rank) - 1;
  if (extra <= 0) return out;
  const key = (Object.keys(item.mods) as Array<keyof Mods>)[0];
  const step = key === 'xp' ? 10 : key === 'hp' || key === 'revive' ? 4 : 1;
  // A second star every turn would break fights, so star items grow tougher instead.
  if (key === 'stars') out.hp = (out.hp ?? 0) + extra * 4;
  else out[key] = (out[key] ?? 0) + extra * step;
  return out;
}

export const relicFor = (beast: BeastId): Item => ITEMS.find((i) => i.beast === beast)!;
