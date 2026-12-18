'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCards } from '@/components/cards/useCards';
import type { CardSummary } from '@/lib/cards/types';
import type { BossPayload } from '@/lib/govlins/boss';
import { buildHero, type Hero } from '@/lib/govlins/hero';
import { QUESTS, type Run } from '@/lib/govlins/quest';
import { EMPTY_SAVE, gainItem, gainXp, parseSave, type Save } from '@/lib/govlins/save';
import { PARTY_BUDGET, partyCost } from '@/lib/govlins/party';

const SAVE_KEY = 'adapolis:govlins';
const RUN_KEY = 'adapolis:govlins:run:1';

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

function parseRun(raw: string | null): Run | null {
  try {
    const run = raw ? (JSON.parse(raw) as Run) : null;
    return run && QUESTS.some((q) => q.id === run.quest) && Array.isArray(run.party) && run.scene ? run : null;
  } catch {
    return null;
  }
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
  setRun: (run: Run | null) => void;
  /** Leave the current quest, keeping what was found. */
  leave: () => void;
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
}

export function useGovlins(): Govlins {
  const { cards, loaded } = useCards();
  const [save, setSave] = useState<Save>(EMPTY_SAVE);
  const [run, setRunState] = useState<Run | null>(null);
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
      .then((r) => r.json() as Promise<{ signed_in?: boolean; drep_ids?: string[] }>)
      .then((b) => {
        if (!live) return;
        setSignedIn(Boolean(b.signed_in));
        setHeld(new Set(b.drep_ids ?? []));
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
    setRunState(parseRun(read(RUN_KEY)));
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

  const update = useCallback((change: (s: Save) => Save) => {
    const next = change(saveRef.current);
    saveRef.current = next;
    setSave(next);
    write(SAVE_KEY, JSON.stringify(next));
  }, []);

  const heroFor = useCallback((id: string) => {
    const c = cards.get(id);
    return c ? buildHero(c, save, held.has(id)) : null;
  }, [cards, save, held]);
  const party = useMemo(() => save.party.map(heroFor).filter((h): h is Hero => h !== null), [save.party, heroFor]);

  const keepRun = useCallback((next: Run | null) => {
    setRunState(next);
    write(RUN_KEY, next ? JSON.stringify(next) : null);
  }, []);

  const setRun = useCallback(
    (next: Run | null) => {
      if (next?.scene.at === 'over' && run?.scene.at !== 'over') {
        const won = next.scene.won;
        setBefore(party);
        update((s) => bank(s, next, new Map(party.map((h) => [h.id, h])), won ? 'won' : 'lost'));
      }
      keepRun(next);
    },
    [run, party, update, keepRun]
  );

  const leave = useCallback(() => {
    if (run && run.scene.at !== 'over') update((s) => bank(s, run, new Map(party.map((h) => [h.id, h])), run.scene.at === 'battle' ? 'lost' : 'left'));
    keepRun(null);
  }, [run, party, update, keepRun]);

  // A quest saved before one of its DReps retired can't go on.
  const broken = run !== null && loaded && cards.size > 0 && run.party.some((id) => !cards.has(id));
  useEffect(() => {
    if (broken) keepRun(null);
  }, [broken, keepRun]);

  const spent = partyCost(party.map((h) => h.card), held);
  return { ready, cards, cardsLoaded: loaded, save, update, party, heroFor, run: broken ? null : run, setRun, leave, before, bosses, bossError, held, signedIn, spent, overBudget: spent > PARTY_BUDGET };
}
