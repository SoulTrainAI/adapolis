'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCards } from '@/components/cards/useCards';
import type { CardSummary } from '@/lib/cards/types';
import type { BossPayload } from '@/lib/govlins/boss';
import { bossXp, raid, type Boss } from '@/lib/govlins/boss';
import { relicFor } from '@/lib/govlins/items';
import { buildHero, type Hero } from '@/lib/govlins/hero';
import { QUESTS, startRun, type QuestId, type Run } from '@/lib/govlins/quest';
import { applyStep, outcomeOf, type Step } from '@/lib/govlins/replay';
import { EMPTY_SAVE, choosePath as choosePathLocal, gainItem, gainXp, lootBoss, mergeSaves, parseSave, type Save } from '@/lib/govlins/save';
import { bestCopy, heroesFrom, type Chronicle, type Snapshot } from '@/lib/govlins/snapshot';
import { PARTY_BUDGET, partyCost } from '@/lib/govlins/party';

const SAVE_KEY = 'adapolis:govlins';
const OLD_RUN_KEY = 'adapolis:govlins:run:1';
const RUN_KEY = 'adapolis:govlins:run:2';
/** Wait this long after a change before saving to the wallet, so a burst of moves is one save. */
const CLOUD_DELAY_MS = 2000;

/** Where progress is kept: this browser only, or also the signed-in wallet. */
export type Cloud = 'local' | 'syncing' | 'saved' | 'error';

// Storage can be full, blocked or private; the game still plays, it just isn't kept.
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    return;
  }
}

/**
 * A quest in progress. A checked quest (signed in) has the server's id and the
 * party snapshot it was started with, and keeps every move, so the server can
 * replay it at the end.
 */
export interface Session {
  run: Run;
  id: string | null;
  snapshot: Snapshot | null;
  log: Step[];
}

function parseRun(raw: string | null): Run | null {
  try {
    const run = raw ? (JSON.parse(raw) as Run) : null;
    return run && QUESTS.some((q) => q.id === run.quest) && Array.isArray(run.party) && run.scene ? run : null;
  } catch {
    return null;
  }
}

const relicId = (boss: Boss) => relicFor(boss.beast).id;

function parseSession(raw: string | null): Session | null {
  try {
    const s = raw ? (JSON.parse(raw) as Session) : null;
    return s && parseRun(JSON.stringify(s.run)) && Array.isArray(s.log) ? s : null;
  } catch {
    return null;
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(out.error ?? `The server said HTTP ${r.status}. Try again in a minute.`);
  return out;
}

/** Banks a finished or abandoned quest. Losing keeps the XP but drops the loot. */
function bank(save: Save, run: Run, heroes: Map<string, Hero>, outcome: 'won' | 'lost' | 'left'): Save {
  const xp = Object.fromEntries(run.party.map((id) => [id, run.xp * (1 + (heroes.get(id)?.mods.xp ?? 0) / 100)]));
  let next = gainXp(save, xp);
  if (outcome !== 'lost') for (const id of run.found) next = gainItem(next, id);
  if (outcome === 'won') next = { ...next, clears: { ...next.clears, [run.quest]: (next.clears[run.quest] ?? 0) + 1 } };
  if (run.quest === 'backlog') next = { ...next, depth: Math.max(next.depth, run.step) };
  return next;
}

export interface Govlins {
  ready: boolean;
  cards: Map<string, CardSummary>;
  cardsLoaded: boolean;
  save: Save;
  update: (change: (s: Save) => Save) => void;
  party: Hero[];
  heroFor: (id: string) => Hero | null;
  run: Run | null;
  /** The heroes on the current quest, as it was started. */
  runHeroes: Hero[];
  /** Whether the current quest is being checked by the server and counts toward cards. */
  checked: boolean;
  begin: (quest: QuestId) => Promise<void>;
  step: (step: Step) => void;
  /** Leave the current quest, keeping what was found. */
  leave: () => void;
  /** Close the end-of-quest screen. */
  closeRun: () => void;
  /** Problem starting or counting a quest, with a retry where it helps. */
  questError: string | null;
  retrySettle: (() => void) | null;
  settling: boolean;
  loot: (boss: Boss) => Promise<string | null>;
  choosePath: (heroId: string, path: string) => Promise<string | null>;
  bind: (drepId: string) => Promise<string | null>;
  /** The story of each card copy the wallet holds. */
  chronicles: Chronicle[];
  /** The party as it was before the last quest was banked, to show who levelled up. */
  before: Hero[];
  bosses: BossPayload | null;
  bossError: string | null;
  /** DReps whose ADApolis cards the signed-in wallet holds; they join free. */
  held: ReadonlySet<string>;
  /** Null until known. */
  signedIn: boolean | null;
  /** Stars the party uses, and whether it fits the budget (it may not after a card is sold). */
  spent: number;
  overBudget: boolean;
  cloud: Cloud;
}

export function useGovlins(): Govlins {
  const { cards, loaded } = useCards();
  const [save, setSave] = useState<Save>(EMPTY_SAVE);
  const [session, setSession] = useState<Session | null>(null);
  const run = session?.run ?? null;
  const [chronicles, setChronicles] = useState<Chronicle[]>([]);
  const [questError, setQuestError] = useState<string | null>(null);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [settling, setSettling] = useState(false);
  const [before, setBefore] = useState<Hero[]>([]);
  const [ready, setReady] = useState(false);
  const [bosses, setBosses] = useState<BossPayload | null>(null);
  const [bossError, setBossError] = useState<string | null>(null);
  const saveRef = useRef(save);
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/govlins/held')
      .then((r) => r.json() as Promise<{ signed_in?: boolean; drep_ids?: string[]; chronicles?: Chronicle[] }>)
      .then((b) => {
        if (!live) return;
        setSignedIn(Boolean(b.signed_in));
        setHeld(new Set(b.drep_ids ?? []));
        setChronicles(b.chronicles ?? []);
      })
      .catch(() => live && setSignedIn(false));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const s = parseSave(read(SAVE_KEY));
    saveRef.current = s;
    setSave(s);
    const old = parseRun(read(OLD_RUN_KEY));
    setSession(parseSession(read(RUN_KEY)) ?? (old ? { run: old, id: null, snapshot: null, log: [] } : null));
    setReady(true);
  }, []);

  useEffect(() => {
    let live = true;
    fetch('/api/govlins/bosses')
      .then(async (r) => {
        const body = (await r.json()) as BossPayload & { error?: string };
        if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
        if (live) setBosses(body);
      })
      .catch((e: unknown) => live && setBossError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, []);

  const [cloud, setCloud] = useState<Cloud>('local');
  const cloudOn = useRef(false);
  const timer = useRef<number | null>(null);

  const keep = useCallback((next: Save) => {
    saveRef.current = next;
    setSave(next);
    write(SAVE_KEY, JSON.stringify(next));
  }, []);

  const push = useCallback(
    async (keepalive = false) => {
      if (!cloudOn.current) return;
      timer.current = null;
      const sent = saveRef.current;
      setCloud('syncing');
      try {
        const r = await fetch('/api/govlins/save', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ save: sent }), keepalive });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const merged = parseSave(JSON.stringify(((await r.json()) as { save: unknown }).save));
        // Another device may have added progress; take it, unless the player changed something meanwhile.
        if (saveRef.current === sent && JSON.stringify(merged) !== JSON.stringify(sent)) keep(merged);
        setCloud('saved');
      } catch {
        setCloud('error');
      }
    },
    [keep]
  );

  const update = useCallback(
    (change: (s: Save) => Save) => {
      keep({ ...change(saveRef.current), saved_at: Date.now() });
      if (!cloudOn.current) return;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void push(), CLOUD_DELAY_MS);
    },
    [keep, push]
  );

  // Once signed in, combine this browser's progress with the wallet's.
  useEffect(() => {
    if (!signedIn || !ready) return;
    let live = true;
    setCloud('syncing');
    fetch('/api/govlins/save', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const body = (await r.json()) as { save: unknown };
        if (!live) return;
        const stored = body.save ? parseSave(JSON.stringify(body.save)) : EMPTY_SAVE;
        keep(mergeSaves(saveRef.current, stored));
        cloudOn.current = true;
        void push();
      })
      .catch(() => live && setCloud('error'));
    return () => {
      live = false;
    };
  }, [signedIn, ready, keep, push]);

  // Don't lose the last few seconds if the tab closes before the delayed save.
  useEffect(() => {
    const flush = () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        void push(true);
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [push]);

  const heroFor = useCallback(
    (id: string) => {
      const c = cards.get(id);
      if (!c) return null;
      // A held card plays as that copy, with its own story.
      const copy = held.has(id) ? bestCopy(chronicles, id) : null;
      return buildHero(c, copy ? { ...save, heroes: { ...save.heroes, [id]: { xp: copy.xp, path: copy.path, hits: copy.hits } } } : save, held.has(id));
    },
    [cards, save, held, chronicles]
  );
  const party = useMemo(() => save.party.map(heroFor).filter((h): h is Hero => h !== null), [save.party, heroFor]);
  const runHeroes = useMemo(() => (session?.snapshot ? heroesFrom(session.snapshot) : party), [session?.snapshot, party]);

  const keepSession = useCallback((next: Session | null) => {
    setSession(next);
    write(RUN_KEY, next ? JSON.stringify(next) : null);
    write(OLD_RUN_KEY, null);
  }, []);

  const applyServer = useCallback(
    (out: { save?: unknown; chronicles?: Chronicle[] }) => {
      if (out.save) keep(parseSave(JSON.stringify(out.save)));
      if (out.chronicles) setChronicles(out.chronicles);
    },
    [keep]
  );

  /** Sends any waiting save first, so the server sees the party and gear the player sees. */
  const flush = useCallback(async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      await push();
    }
  }, [push]);

  const settle = useCallback(
    async (s: Session) => {
      if (!s.id) return;
      setSettling(true);
      setQuestError(null);
      setRetry(null);
      try {
        applyServer(await post<{ save: unknown; chronicles: Chronicle[] }>('/api/govlins/runs/settle', { id: s.id, steps: s.log }));
      } catch (e) {
        setQuestError(`Your quest couldn’t be counted: ${e instanceof Error ? e.message : String(e)}`);
        setRetry(() => () => void settle(s));
      } finally {
        setSettling(false);
      }
    },
    [applyServer]
  );

  const finish = useCallback(
    (s: Session, outcome: 'won' | 'lost' | 'left') => {
      setBefore(party);
      if (s.id) void settle(s);
      else {
        const heroes = new Map(runHeroes.map((h) => [h.id, h]));
        update((x) => bank(x, s.run, heroes, outcome));
      }
    },
    [party, runHeroes, settle, update]
  );

  const begin = useCallback(
    async (quest: QuestId) => {
      setQuestError(null);
      if (cloudOn.current) {
        try {
          await flush();
          const out = await post<{ id: string; quest: QuestId; seed: string; snapshot: Snapshot }>('/api/govlins/runs', { quest, party: saveRef.current.party });
          keepSession({ run: startRun(out.quest, heroesFrom(out.snapshot), out.seed), id: out.id, snapshot: out.snapshot, log: [] });
          return;
        } catch (e) {
          setQuestError(`This quest won’t count toward your cards: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      keepSession({ run: startRun(quest, party, `${Date.now()}${Math.random()}`), id: null, snapshot: null, log: [] });
    },
    [flush, keepSession, party]
  );

  const step = useCallback(
    (st: Step) => {
      if (!session) return;
      const next = applyStep(session.run, new Map(runHeroes.map((h) => [h.id, h])), st);
      if (!next) return;
      const s: Session = { ...session, run: next, log: session.id ? [...session.log, st] : [] };
      keepSession(s);
      if (next.scene.at === 'over') finish(s, outcomeOf(next));
    },
    [session, runHeroes, keepSession, finish]
  );

  const leave = useCallback(() => {
    if (session && session.run.scene.at !== 'over') finish(session, outcomeOf(session.run));
    keepSession(null);
  }, [session, finish, keepSession]);

  const closeRun = useCallback(() => {
    keepSession(null);
    setQuestError(null);
    setRetry(null);
  }, [keepSession]);

  const loot = useCallback(
    async (boss: Boss) => {
      if (!cloudOn.current) {
        const r = raid(boss, party);
        update((x) => lootBoss(x, boss.proposal_id, relicId(boss), bossXp(r)));
        return null;
      }
      try {
        await flush();
        applyServer(await post<{ save: unknown; chronicles: Chronicle[] }>('/api/govlins/loot', { proposal_id: boss.proposal_id }));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    [party, update, flush, applyServer]
  );

  const choosePath = useCallback(
    async (heroId: string, path: string) => {
      if (!cloudOn.current) {
        update((x) => choosePathLocal(x, heroId, path));
        return null;
      }
      try {
        applyServer(await post<{ save: unknown; chronicles: Chronicle[] }>('/api/govlins/path', { drep_id: heroId, path }));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    [update, applyServer]
  );

  const bind = useCallback(
    async (drepId: string) => {
      const blank = chronicles.find((c) => c.drep_id === drepId && c.xp === 0 && !c.bound);
      if (!blank) return 'None of your copies of this card is blank.';
      try {
        applyServer(await post<{ save: unknown; chronicles: Chronicle[] }>('/api/govlins/bind', { policy_id: blank.policy_id, asset_name: blank.asset_name }));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    [chronicles, applyServer]
  );

  // A quest saved before one of its DReps retired can't go on (a checked quest keeps its own snapshot).
  const broken = session !== null && !session.snapshot && loaded && cards.size > 0 && session.run.party.some((id) => !cards.has(id));
  useEffect(() => {
    if (broken) keepSession(null);
  }, [broken, keepSession]);

  const spent = partyCost(party.map((h) => h.card), held);
  return {
    ready, cards, cardsLoaded: loaded, save, update, party, heroFor, run: broken ? null : run, runHeroes, checked: Boolean(session?.id), begin, step, leave, closeRun,
    questError, retrySettle: retry, settling, loot, choosePath, bind, chronicles,
    before, bosses, bossError, held, signedIn, spent, overBudget: spent > PARTY_BUDGET, cloud,
  };
}
