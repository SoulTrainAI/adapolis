import type { CardSummary } from '@/lib/cards/types';
import { buildHero, type Hero } from './hero';
import { EMPTY_SAVE, type Save } from './save';

/** One card the player holds, with the story ADApolis keeps for that copy. */
export interface Chronicle {
  network: string;
  policy_id: string;
  asset_name: string;
  drep_id: string;
  xp: number;
  path: string | null;
  /** Governance actions this copy helped beat by its DRep really voting. */
  hits: string[];
  quests: number;
  /** Whether a player has already moved free progress into this copy. */
  bound: boolean;
  history: ChronicleEvent[];
}

export interface ChronicleEvent {
  at: string;
  kind: 'bind' | 'quest' | 'boss' | 'path';
  xp?: number;
  note?: string;
}

/** The copy that plays for a DRep when a player holds several: the most experienced. */
export function bestCopy(list: Chronicle[], drepId: string): Chronicle | null {
  return (
    list
      .filter((c) => c.drep_id === drepId)
      .sort((a, b) => b.xp - a.xp || (a.asset_name < b.asset_name ? -1 : 1))[0] ?? null
  );
}

export const copyKey = (c: Pick<Chronicle, 'policy_id' | 'asset_name'>) => `${c.policy_id}|${c.asset_name}`;

/**
 * Everything needed to build a party exactly the same way in the browser and on
 * the server: the cards as they were when the quest began, each hero's
 * progress (a held card's own story, or free progress), and the gear they carry.
 */
export interface Snapshot {
  cards: CardSummary[];
  progress: Save['heroes'];
  items: Save['items'];
  /** DRep → the held copy playing for them. */
  copies: Record<string, { policy_id: string; asset_name: string; network: string }>;
}

export function heroesFrom(s: Snapshot): Hero[] {
  const save: Save = { ...EMPTY_SAVE, heroes: s.progress, items: s.items };
  return s.cards.map((c) => buildHero(c, save, Boolean(s.copies[c.drep_id])));
}

/** Builds a snapshot from a save, the cards, and the chronicles of copies the player holds. */
export function snapshotFor(party: string[], cards: Map<string, CardSummary>, save: Save, chronicles: Chronicle[]): Snapshot {
  const out: Snapshot = { cards: [], progress: {}, items: {}, copies: {} };
  for (const id of party) {
    const card = cards.get(id);
    if (!card) continue;
    out.cards.push(card);
    const copy = bestCopy(chronicles, id);
    if (copy) {
      out.copies[id] = { policy_id: copy.policy_id, asset_name: copy.asset_name, network: copy.network };
      out.progress[id] = { xp: copy.xp, path: copy.path, hits: copy.hits };
    } else out.progress[id] = save.heroes[id] ?? { xp: 0, path: null, hits: [] };
  }
  for (const [itemId, owned] of Object.entries(save.items)) if (owned.holder && party.includes(owned.holder)) out.items[itemId] = owned;
  return out;
}
