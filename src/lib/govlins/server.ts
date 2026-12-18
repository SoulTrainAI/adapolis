/**
 * Govlins rules the server enforces for signed-in players. Card stories
 * (chronicles) and XP that can move into a card only change here, after the
 * server has checked what happened: quests by replaying the player's moves,
 * bosses against real votes. Storage is passed in, so this is testable.
 */

import type { CardSummary } from '@/lib/cards/types';
import type { HeroMap } from './battle';
import { bossXp, raid, type BossPayload } from './boss';
import { CLASSES, PATH_LEVEL } from './classes';
import { levelFor } from './hero';
import { relicFor } from './items';
import { PARTY_BUDGET, PARTY_SIZE, partyCost } from './party';
import { QUESTS, questById, startRun, type QuestId } from './quest';
import { outcomeOf, replay, type Step } from './replay';
import { EMPTY_SAVE, equip, gainItem, type Save } from './save';
import { copyKey, heroesFrom, snapshotFor, type Chronicle, type ChronicleEvent, type Snapshot } from './snapshot';

/** XP earned while signed in, per DRep: the only free progress that can move into a card. */
export type Verified = Record<string, { xp: number; hits: string[] }>;

export interface Wallet {
  save: Save;
  verified: Verified;
}

export interface HeldAsset {
  network: string;
  policy_id: string;
  asset_name: string;
  drep_id: string;
}

export interface RunRow {
  id: string;
  stake_address: string;
  quest: QuestId;
  seed: string;
  snapshot: Snapshot;
  status: 'open' | 'settled' | 'void';
  created_at: string;
}

export interface Store {
  wallet(stake: string): Promise<Wallet | null>;
  saveWallet(stake: string, w: Wallet): Promise<void>;
  chronicles(assets: Array<Pick<HeldAsset, 'policy_id' | 'asset_name'>>): Promise<Chronicle[]>;
  saveChronicle(c: Chronicle): Promise<void>;
  createRun(r: RunRow): Promise<void>;
  run(id: string): Promise<RunRow | null>;
  /** Marks open runs as void (all of the wallet's, or one). */
  voidRuns(stake: string, id?: string): Promise<void>;
  /** Moves an open run to settled; false if it wasn't open (already settled, or settling elsewhere). */
  claimRun(id: string, result: unknown): Promise<boolean>;
}

export interface Deps {
  store: Store;
  cards: () => Promise<Map<string, CardSummary>>;
  held: (stake: string) => Promise<HeldAsset[]>;
  bosses: () => Promise<BossPayload>;
  now: () => Date;
  newId: () => string;
}

export class GameError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const RUN_HOURS = 48;
const HISTORY = 50;

const fresh = (a: HeldAsset): Chronicle => ({ ...a, xp: 0, path: null, hits: [], quests: 0, bound: false, history: [] });

function logEvent(c: Chronicle, e: Omit<ChronicleEvent, 'at'>, at: Date): Chronicle {
  return { ...c, history: [...c.history, { ...e, at: at.toISOString() }].slice(-HISTORY) };
}

/** The player's save, and the story of every card they hold (new copies start blank). */
export async function stateFor(d: Deps, stake: string): Promise<{ wallet: Wallet; chronicles: Chronicle[]; held: HeldAsset[] }> {
  const [stored, held] = await Promise.all([d.store.wallet(stake), d.held(stake)]);
  const known = new Map((await d.store.chronicles(held)).map((c) => [copyKey(c), c]));
  return { wallet: stored ?? { save: EMPTY_SAVE, verified: {} }, held, chronicles: held.map((a) => known.get(copyKey(a)) ?? fresh(a)) };
}

function credit(w: Wallet, byCopy: Map<string, Chronicle>, snap: Snapshot['copies'], id: string, xp: number, hit: string | null, event: Omit<ChronicleEvent, 'at'>, at: Date) {
  const copy = snap[id];
  if (copy) {
    const c = byCopy.get(copyKey(copy));
    if (!c) return;
    byCopy.set(copyKey(c), logEvent({ ...c, xp: c.xp + xp, hits: hit && !c.hits.includes(hit) ? [...c.hits, hit] : c.hits, quests: c.quests + (event.kind === 'quest' ? 1 : 0) }, { ...event, xp }, at));
    return;
  }
  const h = w.save.heroes[id] ?? { xp: 0, path: null, hits: [] };
  const v = w.verified[id] ?? { xp: 0, hits: [] };
  w.save.heroes[id] = { ...h, xp: h.xp + xp, hits: hit && !h.hits.includes(hit) ? [...h.hits, hit] : h.hits };
  w.verified[id] = { xp: v.xp + xp, hits: hit && !v.hits.includes(hit) ? [...v.hits, hit] : v.hits };
}

const mapOf = (heroes: ReturnType<typeof heroesFrom>): HeroMap => new Map(heroes.map((h) => [h.id, h]));

export async function startQuest(d: Deps, stake: string, quest: string, party: string[]) {
  const q = QUESTS.find((x) => x.id === quest);
  if (!q) throw new GameError('There’s no quest by that name.');
  const ids = Array.from(new Set(party)).slice(0, PARTY_SIZE + 1);
  if (ids.length === 0 || ids.length > PARTY_SIZE) throw new GameError(`A party is 1 to ${PARTY_SIZE} heroes.`);
  const [{ wallet, chronicles, held }, cards] = await Promise.all([stateFor(d, stake), d.cards()]);
  const missing = ids.filter((id) => !cards.has(id));
  if (missing.length) throw new GameError('One of your heroes is no longer a registered DRep. Swap them out first.');
  const heldIds = new Set(held.map((h) => h.drep_id));
  if (partyCost(ids.map((id) => cards.get(id)!), heldIds) > PARTY_BUDGET) throw new GameError(`That party is over ${PARTY_BUDGET} stars.`);
  if (q.needs && !wallet.save.clears[q.needs]) throw new GameError(`Finish ${questById(q.needs).name} first.`);
  const snapshot = snapshotFor(ids, cards, wallet.save, chronicles);
  const row: RunRow = { id: d.newId(), stake_address: stake, quest: q.id, seed: d.newId(), snapshot, status: 'open', created_at: d.now().toISOString() };
  await d.store.voidRuns(stake);
  await d.store.createRun(row);
  return { id: row.id, quest: row.quest, seed: row.seed, snapshot };
}

export async function settleQuest(d: Deps, stake: string, id: string, steps: Step[]) {
  const row = await d.store.run(id);
  if (!row || row.stake_address !== stake) throw new GameError('That quest isn’t yours.', 404);
  if (row.status !== 'open') throw new GameError('That quest has already been counted.', 409);
  if (d.now().getTime() - new Date(row.created_at).getTime() > RUN_HOURS * 3600_000) {
    await d.store.voidRuns(stake, id);
    throw new GameError(`Quests have to be finished within ${RUN_HOURS} hours to count.`, 410);
  }
  const heroes = heroesFrom(row.snapshot);
  const map = mapOf(heroes);
  const { run, error } = replay(startRun(row.quest, heroes, row.seed), map, steps);
  if (error) {
    await d.store.voidRuns(stake, id);
    throw new GameError(`That quest didn’t check out, so it doesn’t count: ${error}`, 422);
  }
  const outcome = outcomeOf(run);
  if (!(await d.store.claimRun(id, { outcome, xp: run.xp, steps: steps.length }))) throw new GameError('That quest has already been counted.', 409);

  const { wallet, chronicles } = await stateFor(d, stake);
  const w: Wallet = structuredClone(wallet);
  const byCopy = new Map(chronicles.map((c) => [copyKey(c), c]));
  // A copy that left the wallet mid-quest still gets the story it earned.
  const gone = Object.entries(row.snapshot.copies).filter(([, c]) => !byCopy.has(copyKey(c)));
  for (const c of await d.store.chronicles(gone.map(([, c]) => c))) byCopy.set(copyKey(c), c);
  for (const [drep, c] of gone) if (!byCopy.has(copyKey(c))) byCopy.set(copyKey(c), fresh({ ...c, drep_id: drep }));

  const at = d.now();
  const q = questById(row.quest);
  for (const h of heroes) credit(w, byCopy, row.snapshot.copies, h.id, Math.round(run.xp * (1 + h.mods.xp / 100)), null, { kind: 'quest', note: `${q.name}: ${outcome}` }, at);
  if (outcome !== 'lost') for (const item of run.found) w.save = gainItem(w.save, item);
  if (outcome === 'won') w.save = { ...w.save, clears: { ...w.save.clears, [q.id]: (w.save.clears[q.id] ?? 0) + 1 } };
  if (q.endless) w.save = { ...w.save, depth: Math.max(w.save.depth, run.step) };
  w.save = { ...w.save, saved_at: at.getTime() };

  await d.store.saveWallet(stake, w);
  const touched = Object.values(row.snapshot.copies).map((c) => byCopy.get(copyKey(c))!);
  for (const c of touched) await d.store.saveChronicle(c);
  return { outcome, xp: run.xp, save: w.save, chronicles: (await stateFor(d, stake)).chronicles };
}

export async function lootBossServer(d: Deps, stake: string, proposalId: string) {
  const [{ wallet, chronicles }, cards, bosses] = await Promise.all([stateFor(d, stake), d.cards(), d.bosses()]);
  const boss = bosses.bosses.find((b) => b.proposal_id === proposalId);
  if (!boss) throw new GameError('That boss isn’t on the board any more.', 404);
  if (wallet.save.looted.includes(proposalId)) throw new GameError('You’ve already opened that chest.', 409);
  const snap = snapshotFor(wallet.save.party, cards, wallet.save, chronicles);
  const r = raid(boss, heroesFrom(snap));
  if (r.state !== 'slain') throw new GameError('That boss is still standing.');
  const w: Wallet = structuredClone(wallet);
  const byCopy = new Map(chronicles.map((c) => [copyKey(c), c]));
  const at = d.now();
  for (const [id, xp] of Object.entries(bossXp(r))) credit(w, byCopy, snap.copies, id, Math.round(xp), proposalId, { kind: 'boss', note: boss.title.slice(0, 80) }, at);
  w.save = { ...gainItem(w.save, relicFor(boss.beast).id), looted: [...w.save.looted, proposalId], saved_at: at.getTime() };
  await d.store.saveWallet(stake, w);
  for (const c of Object.values(snap.copies)) await d.store.saveChronicle(byCopy.get(copyKey(c))!);
  return { save: w.save, chronicles: (await stateFor(d, stake)).chronicles, relic: relicFor(boss.beast).id };
}

export async function choosePathServer(d: Deps, stake: string, drepId: string, path: string) {
  const [{ wallet, chronicles }, cards] = await Promise.all([stateFor(d, stake), d.cards()]);
  const card = cards.get(drepId);
  if (!card) throw new GameError('No card for that DRep.', 404);
  const snap = snapshotFor([drepId], cards, wallet.save, chronicles);
  const [hero] = heroesFrom(snap);
  if (!hero.cls.paths.some((p) => p.id === path)) throw new GameError(`${CLASSES[hero.cls.id].name}s can’t take that path.`);
  if (!hero.canChoosePath) throw new GameError(hero.level < PATH_LEVEL ? `Paths open at level ${PATH_LEVEL}.` : 'They’ve already chosen a path.');
  const copy = snap.copies[drepId];
  if (copy) {
    const c = chronicles.find((x) => copyKey(x) === copyKey(copy))!;
    await d.store.saveChronicle(logEvent({ ...c, path }, { kind: 'path', note: path }, d.now()));
  } else {
    const w: Wallet = structuredClone(wallet);
    w.save.heroes[drepId] = { ...(w.save.heroes[drepId] ?? { xp: 0, hits: [] }), path };
    await d.store.saveWallet(stake, w);
  }
  return stateFor(d, stake).then((s) => ({ save: s.wallet.save, chronicles: s.chronicles }));
}

/** Moves a DRep's checked free progress into a blank copy of their card. Free progress for them starts again. */
export async function bindProgress(d: Deps, stake: string, policyId: string, assetName: string) {
  const { wallet, chronicles } = await stateFor(d, stake);
  const c = chronicles.find((x) => x.policy_id === policyId && x.asset_name === assetName);
  if (!c) throw new GameError('Your wallet doesn’t hold that card.', 403);
  if (c.bound || c.xp > 0) throw new GameError('That card already has a story of its own. Progress can only move into a blank card.');
  const v = wallet.verified[c.drep_id];
  if (!v || v.xp <= 0) throw new GameError('You have no checked progress for this DRep yet. XP earned while signed in can be moved.');
  const free = wallet.save.heroes[c.drep_id];
  const path = free?.path && levelFor(v.xp).level >= PATH_LEVEL ? free.path : null;
  const bound = logEvent({ ...c, xp: v.xp, hits: v.hits, path, bound: true }, { kind: 'bind', xp: v.xp }, d.now());
  const w: Wallet = structuredClone(wallet);
  w.save.heroes[c.drep_id] = { xp: 0, path: null, hits: [] };
  delete w.verified[c.drep_id];
  w.save.saved_at = d.now().getTime();
  await d.store.saveChronicle(bound);
  await d.store.saveWallet(stake, w);
  return stateFor(d, stake).then((s) => ({ save: s.wallet.save, chronicles: s.chronicles }));
}

/**
 * A save sent by the browser. The first one is taken as it is, so progress from
 * before signing in isn't lost (it just can't move into cards). After that only
 * the party and who carries what can change here; XP, items, bosses and quests
 * change only through the checked paths above.
 */
export async function acceptSave(d: Deps, stake: string, incoming: Save): Promise<Save> {
  const stored = await d.store.wallet(stake);
  if (!stored) {
    await d.store.saveWallet(stake, { save: incoming, verified: {} });
    return incoming;
  }
  let save: Save = { ...stored.save, party: incoming.party.slice(0, PARTY_SIZE), saved_at: Math.max(stored.save.saved_at, incoming.saved_at) };
  for (const id of Object.keys(save.items)) save = { ...save, items: { ...save.items, [id]: { ...save.items[id], holder: null } } };
  for (const [id, owned] of Object.entries(incoming.items)) if (owned.holder && save.items[id]) save = equip(save, id, owned.holder);
  await d.store.saveWallet(stake, { save, verified: stored.verified });
  return save;
}
