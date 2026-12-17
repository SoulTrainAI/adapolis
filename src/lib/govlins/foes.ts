export type FoeKind = 'snoozer' | 'nibbler' | 'hoarder' | 'fudder' | 'sneak' | 'chief' | 'king_snooze' | 'unread' | 'hoarder_king' | 'overlord';
export type Trait = 'nap' | 'grow' | 'spread' | 'sneaky' | 'plain' | 'king';

export interface FoeDef {
  kind: FoeKind;
  name: string;
  hp: number;
  bite: number;
  trait: Trait;
  hint: string;
  /** Artwork: costume and colour shift. */
  costume: 'cap' | 'pirate' | 'space' | 'ghost' | 'none';
  hue: number;
}

export const FOES: Record<FoeKind, FoeDef> = {
  snoozer: { kind: 'snoozer', name: 'Snoozer', hp: 20, bite: 13, trait: 'nap', hint: 'Sleeps every other round', costume: 'cap', hue: 0 },
  nibbler: { kind: 'nibbler', name: 'Nibbler', hp: 22, bite: 9, trait: 'plain', hint: 'Bites someone every round', costume: 'none', hue: 0 },
  hoarder: { kind: 'hoarder', name: 'Hoarder', hp: 32, bite: 6, trait: 'grow', hint: 'Bites 3 harder every round', costume: 'pirate', hue: 0 },
  fudder: { kind: 'fudder', name: 'Fudder', hp: 22, bite: 5, trait: 'spread', hint: 'Spreads doubt: hurts everyone', costume: 'ghost', hue: 0 },
  sneak: { kind: 'sneak', name: 'Sneak', hp: 17, bite: 11, trait: 'sneaky', hint: 'Goes for your weakest hero', costume: 'none', hue: 250 },
  chief: { kind: 'chief', name: 'Govlin Chief', hp: 66, bite: 17, trait: 'plain', hint: 'Bites hard every round', costume: 'pirate', hue: 200 },
  king_snooze: { kind: 'king_snooze', name: 'King Snooze', hp: 105, bite: 15, trait: 'king', hint: 'Calls a Snoozer every third round', costume: 'cap', hue: 300 },
  unread: { kind: 'unread', name: 'The Unread', hp: 104, bite: 15, trait: 'king', hint: 'Calls a Fudder every third round', costume: 'ghost', hue: 210 },
  hoarder_king: { kind: 'hoarder_king', name: 'The Hoarder King', hp: 110, bite: 16, trait: 'king', hint: 'Calls a Hoarder every third round', costume: 'pirate', hue: 320 },
  overlord: { kind: 'overlord', name: 'Overlord of Overdue', hp: 105, bite: 16, trait: 'king', hint: 'Calls a Sneak every third round', costume: 'space', hue: 180 },
};

export const MINION: Partial<Record<FoeKind, FoeKind>> = { king_snooze: 'snoozer', unread: 'fudder', hoarder_king: 'hoarder', overlord: 'sneak' };
