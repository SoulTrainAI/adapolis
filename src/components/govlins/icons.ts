import {
  AlarmClock, Axe, BookMarked, Bone, CalendarDays, Coins, Cookie, Crosshair, Crown, Dog, Feather, Flame, Footprints, Gavel, Gem, HandCoins, HandHeart, Hammer,
  HeartPulse, Lamp, Megaphone, Music, PenTool, Server, Shield, ShieldHalf, Shirt, Skull, Sword, Swords, Target, Tent, Users, Wallet, Package, Dices, type LucideIcon,
} from 'lucide-react';
import type { ClassId } from '@/lib/govlins/classes';
import type { RoomKind } from '@/lib/govlins/quest';
import type { Rarity } from '@/lib/govlins/items';

export const ITEM_ICONS: Record<string, LucideIcon> = {
  block_hammer: Hammer, quill: Feather, slingshot: Target, gavel: Gavel, forked_spear: Swords, megaphone: Megaphone, genesis_blade: Sword,
  mempool_vest: Shirt, paper_shield: Shield, cold_wallet: Wallet, cloak: Users, spiked_ledger: BookMarked, node_plate: Server,
  lucky_ada: Coins, snack: Cookie, lantern: Lamp, almanac: CalendarDays, alarm: AlarmClock,
  hoard_coin: HandCoins, riddle_stone: Gem, hydra_fang: Bone, golem_heart: HeartPulse, third_collar: Dog, phoenix_feather: Flame, kraken_ink: PenTool,
};

export const CLASS_ICONS: Record<ClassId, LucideIcon> = {
  warlord: Crown, barbarian: Axe, knight: ShieldHalf, bard: Music, paladin: HandHeart, ranger: Crosshair, rogue: Sword, wanderer: Footprints,
};

export const ROOM_ICONS: Record<RoomKind, LucideIcon> = { fight: Swords, elite: Skull, treasure: Package, event: Dices, camp: Tent, king: Crown };
export const ROOM_TEXT: Record<RoomKind, { name: string; hint: string }> = {
  fight: { name: 'Swarm', hint: 'A pack of govlins. Sometimes they drop things.' },
  elite: { name: 'Chief', hint: 'A tougher fight that always pays in gear.' },
  treasure: { name: 'Treasure', hint: 'Two items. You can carry one.' },
  event: { name: 'Strange noise', hint: 'No fighting. Roll a d20 and see.' },
  camp: { name: 'Campfire', hint: 'Everyone heals half their HP.' },
  king: { name: 'The throne room', hint: 'Whoever’s in charge is in here.' },
};

export const RARITY: Record<Rarity, { label: string; text: string; ring: string; tile: string }> = {
  common: { label: 'Common', text: 'text-slate-300', ring: 'border-slate-600', tile: 'bg-slate-800 text-slate-200' },
  rare: { label: 'Rare', text: 'text-sky-300', ring: 'border-sky-600', tile: 'bg-sky-950 text-sky-200' },
  epic: { label: 'Epic', text: 'text-violet-300', ring: 'border-violet-500', tile: 'bg-violet-950 text-violet-200' },
  relic: { label: 'Relic', text: 'text-amber-300', ring: 'border-amber-400', tile: 'bg-amber-950 text-amber-200' },
};

