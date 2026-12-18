'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpCircle, Dices, Gem, Plus, Search, X } from 'lucide-react';
import { CLASS_LIST, classOf, type ClassId } from '@/lib/govlins/classes';
import { baseStats, buildHero, type Hero } from '@/lib/govlins/hero';
import { PARTY_BUDGET, PARTY_SIZE, isActive, starPrice, suggestParty } from '@/lib/govlins/party';
import type { CardSummary } from '@/lib/cards/types';
import { CLASS_ICONS } from './icons';
import { HeroSheet } from './HeroSheet';
import { Bar, Portrait, Stars, btn, frameFor } from './parts';
import type { Govlins } from './useGovlins';

const PAGE = 24;

function SaveNote({ game }: { game: Govlins }) {
  const text =
    game.cloud === 'saved' || game.cloud === 'syncing'
      ? 'Progress is saved to your wallet, so it follows you to other devices.'
      : game.cloud === 'error'
        ? 'Couldn’t reach your wallet save just now. Progress is safe in this browser and will be sent again with your next change.'
        : game.signedIn === false
          ? 'Progress is saved in this browser. Sign in with your wallet to keep it on every device.'
          : null;
  return text ? <p className="mb-1 text-xs text-slate-400">{text}</p> : null;
}

function YourCard() {
  return (
    <span className="flex items-center gap-1 text-sm font-semibold text-emerald-300">
      <Gem className="h-4 w-4 shrink-0" aria-hidden /> Your card · free
    </span>
  );
}

function HeroTile({ hero, onOpen, onRemove }: { hero: Hero; onOpen: () => void; onRemove: (() => void) | null }) {
  const Icon = CLASS_ICONS[hero.cls.id];
  return (
    <li className={`relative overflow-hidden rounded-xl border-2 bg-slate-900 ${frameFor(hero)}`}>
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`Open ${hero.name}, level ${hero.level} ${hero.title}`}>
        <Portrait card={hero.card} className="aspect-[4/3] w-full sm:aspect-square" />
        <span className="block space-y-1 p-2.5">
          <span className="block truncate font-semibold text-white">{hero.name}</span>
          <span className="flex items-center gap-1.5 text-sm text-violet-200">
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">
              Lv {hero.level} {hero.title}
            </span>
          </span>
          <Bar value={hero.xpNeed ? hero.xpInto : 1} max={hero.xpNeed ?? 1} color="bg-violet-500" label="XP to next level" className="!h-1.5" />
          <span className="flex items-center justify-between text-sm text-slate-300">
            <span>
              {hero.stats.hp} HP · {hero.stats.attack}+d{hero.stats.die}
            </span>
          </span>
          {hero.held && <YourCard />}
          {hero.canChoosePath && (
            <span className="flex items-center gap-1 text-sm font-semibold text-amber-300">
              <ArrowUpCircle className="h-4 w-4" aria-hidden /> Choose a path
            </span>
          )}
        </span>
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Take ${hero.name} out of the party`} className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/80 text-slate-200 hover:text-white">
          <X className="h-5 w-5" />
        </button>
      )}
    </li>
  );
}

function Recruit({ card, reason, level, held, onAdd }: { card: CardSummary; reason: string | null; level: number; held: boolean; onAdd: () => void }) {
  const cls = classOf(card.drep_class?.id);
  const Icon = CLASS_ICONS[cls.id];
  const s = baseStats(card);
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
      <Portrait card={card} className="h-16 w-16 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-white">{card.name ?? `${card.drep_id.slice(0, 12)}…`}</p>
        <p className="flex items-center gap-1.5 text-sm text-violet-200">
          <Icon className="h-4 w-4" aria-hidden /> {cls.name}
          {level > 1 && ` · Lv ${level}`}
          {held ? <Gem className="ml-1 h-4 w-4 text-emerald-300" aria-label="Your card: free" /> : <Stars n={card.draft_cost ?? 1} className="ml-1 text-xs" />}
        </p>
        <p className="text-sm text-slate-300">
          {s.hp} HP · {s.attack}+d{s.die}
          {held && <span className="text-emerald-300"> · Your card, free</span>}
          {reason && <span className="text-amber-200"> · {reason}</span>}
        </p>
      </div>
      <button type="button" onClick={onAdd} disabled={reason !== null} aria-label={`Add ${card.name ?? 'this DRep'} to the party`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-amber-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500">
        <Plus className="h-5 w-5" />
      </button>
    </li>
  );
}

export function PartyTab({ game, locked, goQuest }: { game: Govlins; locked: boolean; goQuest: () => void }) {
  const { cards, save, update, party, held, spent } = game;
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [cls, setCls] = useState<ClassId | 'any' | 'mine'>('any');
  const [shown, setShown] = useState(PAGE);
  const [team, setTeam] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    fetch('/api/fantasy/my-team')
      .then((r) => (r.ok ? (r.json() as Promise<{ team?: { picks: Array<{ drep_id: string }> } | null }>) : null))
      .then((b) => live && setTeam(b?.team?.picks.map((p) => p.drep_id) ?? []))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const pool = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Array.from(cards.values())
      .filter((c) => !save.party.includes(c.drep_id))
      .filter((c) => (q ? (c.name ?? '').toLowerCase().includes(q) || c.drep_id.includes(q) : isActive(c) || held.has(c.drep_id)))
      .filter((c) => cls === 'any' || (cls === 'mine' ? held.has(c.drep_id) : classOf(c.drep_class?.id).id === cls))
      .sort((a, b) => Number(held.has(b.drep_id)) - Number(held.has(a.drep_id)) || (save.heroes[b.drep_id]?.xp ?? 0) - (save.heroes[a.drep_id]?.xp ?? 0) || (a.rank ?? 1e9) - (b.rank ?? 1e9));
  }, [cards, save.party, save.heroes, query, cls, held]);

  const setParty = (ids: string[]) => update((s) => ({ ...s, party: ids.slice(0, PARTY_SIZE) }));
  const teamReady = team.length > 0 && team.every((id) => cards.has(id)) && team.join() !== save.party.join();
  const hero = open ? game.heroFor(open) : null;

  return (
    <div className="space-y-6">
      <section aria-labelledby="party-h">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="party-h" className="font-display text-2xl font-bold">
              Your party
            </h2>
            <SaveNote game={game} />
            <p className="text-sm text-slate-300">
              {party.length} of {PARTY_SIZE} heroes · <span className={spent > PARTY_BUDGET ? 'text-red-300' : ''}>{spent} of {PARTY_BUDGET} stars</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!locked && teamReady && (
              <button type="button" className={btn.line} onClick={() => setParty(team)}>
                Use my Cardanathon team
              </button>
            )}
            {!locked && (
              <button type="button" className={party.length ? btn.line : btn.gold} disabled={cards.size === 0} onClick={() => setParty(suggestParty(Array.from(cards.values()), String(Date.now()), held))}>
                <Dices className="h-4 w-4" aria-hidden /> {party.length ? 'Shuffle' : 'Pick five for me'}
              </button>
            )}
            {party.length > 0 && (
              <button type="button" className={btn.gold} onClick={goQuest} disabled={game.overBudget && !locked}>
                {locked ? 'Back to the quest' : 'Go questing'}
              </button>
            )}
          </div>
        </div>
        {game.overBudget && !locked && (
          <p className="mb-3 rounded-xl border border-red-500/50 bg-red-950/40 p-3 text-sm text-red-100">
            Your party is over {PARTY_BUDGET} stars, probably because a card you held has left your wallet. Take someone out to go questing.
          </p>
        )}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {party.map((h) => (
            <HeroTile key={h.id} hero={h} onOpen={() => setOpen(h.id)} onRemove={locked ? null : () => setParty(save.party.filter((id) => id !== h.id))} />
          ))}
          {party.length < PARTY_SIZE && (
            <li className={`flex min-h-[120px] items-center justify-center rounded-xl border-2 border-dashed border-slate-700 p-4 text-center text-sm text-slate-400 ${party.length === 0 ? 'col-span-full' : ''}`}>
              {party.length === 0 ? 'Every hero is a real DRep. Add up to five below, or have us pick.' : `Room for ${PARTY_SIZE - party.length} more`}
            </li>
          )}
        </ul>
      </section>

      {locked ? (
        <p className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-4 text-sm text-amber-100">Your party is on a quest. Finish it, or leave it, to swap heroes and gear.</p>
      ) : (
        <section aria-labelledby="recruit-h" className="space-y-3">
          <h2 id="recruit-h" className="font-display text-2xl font-bold">
            Recruit heroes
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Search DReps</span>
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShown(PAGE);
                }}
                placeholder="Search DReps by name"
                className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-900 pl-9 pr-3 text-base text-white placeholder:text-slate-400"
              />
            </label>
            <label>
              <span className="sr-only">Class</span>
              <select
                value={cls}
                onChange={(e) => {
                  setCls(e.target.value as ClassId | 'any');
                  setShown(PAGE);
                }}
                className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-base text-white"
              >
                <option value="any">Every class</option>
                {held.size > 0 && <option value="mine">My cards ({held.size})</option>}
                {CLASS_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {cls !== 'any' && cls !== 'mine' && <p className="text-sm text-slate-300">{CLASS_LIST.find((c) => c.id === cls)?.blurb}</p>}
          <p className="flex items-start gap-2 text-sm text-slate-300">
            <Gem className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
            {game.signedIn === false
              ? 'Hold a DRep’s ADApolis card? Sign in with your wallet at the top and that DRep joins your party free, no stars needed.'
              : held.size > 0
                ? `You hold cards of ${held.size} ${held.size === 1 ? 'DRep' : 'DReps'}. They join your party free, no stars needed.`
                : 'Hold a DRep’s ADApolis card and they join your party free, no stars needed.'}
          </p>
          {cards.size === 0 ? (
            <p className="text-slate-400">{game.cardsLoaded ? 'DRep cards couldn’t be loaded. Refresh to try again.' : 'Calling the heroes…'}</p>
          ) : pool.length === 0 ? (
            <p className="text-slate-400">No DReps match. Try another name or class.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {pool.slice(0, shown).map((c) => (
                <Recruit
                  key={c.drep_id}
                  card={c}
                  level={save.heroes[c.drep_id] ? buildHero(c, save).level : 1}
                  held={held.has(c.drep_id)}
                  reason={party.length >= PARTY_SIZE ? 'Party is full' : spent + starPrice(c, held) > PARTY_BUDGET ? 'Not enough stars' : null}
                  onAdd={() => setParty([...save.party, c.drep_id])}
                />
              ))}
            </ul>
          )}
          {pool.length > shown && (
            <button type="button" className={`${btn.line} w-full`} onClick={() => setShown(shown + PAGE)}>
              Show more
            </button>
          )}
        </section>
      )}

      {hero && <HeroSheet hero={hero} save={save} update={update} locked={locked} onClose={() => setOpen(null)} />}
    </div>
  );
}
