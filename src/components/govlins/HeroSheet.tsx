'use client';

import Link from 'next/link';
import { ASCEND_HITS, ASCEND_LEVEL, MAX_LEVEL, PATH_LEVEL } from '@/lib/govlins/classes';
import { BADGE_MODS, CHECK_LABELS, type CheckId, type Hero } from '@/lib/govlins/hero';
import { SLOTS, SLOT_LABELS, itemById, itemMods, type Slot } from '@/lib/govlins/items';
import { describeMods } from '@/lib/govlins/mods';
import { useState } from 'react';
import { equip, heldBy, type Save } from '@/lib/govlins/save';
import { bestCopy } from '@/lib/govlins/snapshot';
import { levelFor } from '@/lib/govlins/hero';
import type { Govlins } from './useGovlins';
import { Bar, ItemTile, Portrait, Sheet, Stars, btn, frameFor } from './parts';

function Stat({ label, value, from }: { label: string; value: string; from: string }) {
  return (
    <div className="rounded-lg bg-slate-800/70 px-3 py-2">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="font-display text-lg font-bold text-white">{value}</p>
      <p className="text-xs text-slate-400">{from}</p>
    </div>
  );
}

function GearSlot({ hero, slot, save, update, locked }: { hero: Hero; slot: Slot; save: Save; update: (c: (s: Save) => Save) => void; locked: boolean }) {
  const held = heldBy(save, hero.id).find((h) => h.item.slot === slot) ?? null;
  const owned = Object.keys(save.items).map(itemById).filter((i) => i !== null && i.slot === slot);
  return (
    <div className="flex items-center gap-3">
      {held ? <ItemTile item={held.item} rank={held.rank} /> : <span className="h-12 w-12 shrink-0 rounded-lg border-2 border-dashed border-slate-700" aria-hidden />}
      <div className="min-w-0 flex-1">
        <label className="block text-xs text-slate-400" htmlFor={`gear-${slot}`}>
          {SLOT_LABELS[slot]}
        </label>
        <select
          id={`gear-${slot}`}
          value={held?.item.id ?? ''}
          disabled={locked || owned.length === 0}
          onChange={(e) => update((s) => (e.target.value ? equip(s, e.target.value, hero.id) : held ? equip(s, held.item.id, null) : s))}
          className="mt-0.5 min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-800 px-2 text-base text-white disabled:opacity-50"
        >
          <option value="">{owned.length ? 'Nothing' : 'None found yet'}</option>
          {owned.map((i) => {
            const own = save.items[i!.id];
            return (
              <option key={i!.id} value={i!.id}>
                {i!.name}
                {own.rank > 1 ? ` +${own.rank - 1}` : ''}
                {own.holder && own.holder !== hero.id ? ' (on another hero)' : ''}
              </option>
            );
          })}
        </select>
        {held && <p className="mt-1 text-sm text-slate-300">{describeMods(itemMods(held.item, held.rank))}</p>}
      </div>
    </div>
  );
}

export function HeroSheet({ hero, game, locked, onClose }: { hero: Hero; game: Govlins; locked: boolean; onClose: () => void }) {
  const { save, update } = game;
  const s = hero.stats;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const act = (p: Promise<string | null>) => {
    setBusy(true);
    setProblem(null);
    void p.then((err) => {
      setBusy(false);
      setProblem(err);
    });
  };
  const copy = hero.held ? bestCopy(game.chronicles, hero.id) : null;
  const blank = game.chronicles.some((c) => c.drep_id === hero.id && c.xp === 0 && !c.bound);
  const free = save.heroes[hero.id]?.xp ?? 0;
  return (
    <Sheet title={hero.name} onClose={onClose}>
      <div className="space-y-5">
        <div className="flex gap-4">
          <Portrait card={hero.card} className={`h-28 w-28 shrink-0 rounded-xl border-2 ${frameFor(hero)}`} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-semibold text-violet-200">
              Level {hero.level} {hero.title}
            </p>
            <p className="text-sm text-slate-300">{hero.cls.blurb}</p>
            {hero.held ? <p className="text-sm font-semibold text-emerald-300">You hold their card, so they join free</p> : <Stars n={hero.starCost} className="text-sm" />}
            <Bar value={hero.xpNeed ? hero.xpInto : 1} max={hero.xpNeed ?? 1} color="bg-violet-500" label="XP to next level" />
            <p className="text-xs text-slate-400">{hero.xpNeed ? `${hero.xpInto} of ${hero.xpNeed} XP to level ${hero.level + 1}` : `Level ${MAX_LEVEL}, the top`}</p>
          </div>
        </div>

        {hero.canChoosePath && (
          <section className="rounded-xl border border-violet-500 bg-violet-950/50 p-4">
            <h3 className="font-semibold text-white">Choose a path</h3>
            <p className="text-sm text-slate-300">This is who they become. You can’t take it back.</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {hero.cls.paths.map((p) => (
                <button key={p.id} type="button" disabled={locked || busy} onClick={() => act(game.choosePath(hero.id, p.id))} className="rounded-lg border border-slate-600 bg-slate-900 p-3 text-left transition hover:border-violet-400 disabled:opacity-50">
                  <span className="block font-semibold text-white">{p.name}</span>
                  <span className="block text-sm text-slate-300">{p.blurb}</span>
                  <span className="mt-1 block text-sm text-violet-200">{describeMods(p.mods)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {problem && (
          <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-100">
            {problem}
          </p>
        )}

        {copy && (
          <section className="rounded-xl border border-emerald-600/50 bg-emerald-950/30 p-4">
            <h3 className="font-semibold text-white">Your card’s story</h3>
            <p className="text-sm text-slate-300">
              This copy ({copy.asset_name}) plays as itself and keeps what it earns, even if you trade it. Anyone can look it up.
            </p>
            <p className="mt-2 text-sm text-slate-200">
              Level {hero.level} · {copy.quests} {copy.quests === 1 ? 'quest' : 'quests'} · {copy.hits.length} {copy.hits.length === 1 ? 'boss' : 'bosses'} beaten
            </p>
            {copy.history.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-slate-400">
                {copy.history
                  .slice(-4)
                  .reverse()
                  .map((e, i) => (
                    <li key={i}>
                      {e.at.slice(0, 10)} · {e.kind === 'bind' ? 'Free progress moved in' : e.kind === 'path' ? 'Chose a path' : e.note}
                      {e.xp ? ` · +${e.xp} XP` : ''}
                    </li>
                  ))}
              </ul>
            )}
            {blank && free > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-slate-200">
                  You also have level {levelFor(free).level} free progress with {hero.name}. Move it into this blank card? Only XP earned while signed in moves, and free progress for them starts again.
                </p>
                <button type="button" className={btn.line} disabled={busy || locked} onClick={() => act(game.bind(hero.id))}>
                  Move it into the card
                </button>
              </div>
            )}
          </section>
        )}

        <section>
          <h3 className="mb-2 font-semibold text-white">From their record</h3>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Strike" value={`${s.attack} + d${s.die}`} from="ADA delegated" />
            <Stat label="HP" value={String(s.hp)} from={`${hero.card.lifetime.votes} votes cast`} />
            <Stat label="Guard when resting" value={String(s.guard)} from="Share of actions voted on" />
            <Stat label={hero.cls.skill.name} value={String(hero.skillPower)} from="Number of delegators" />
          </div>
          <p className="mt-2 text-sm text-slate-300">
            {hero.cls.skill.text(hero.skillPower)}. Costs {hero.cls.skill.cost} {hero.cls.skill.cost === 1 ? 'star' : 'stars'}; a strike costs {s.cost}.
          </p>
        </section>

        <section>
          <h3 className="mb-2 font-semibold text-white">d20 checks</h3>
          <ul className="grid grid-cols-4 gap-2 text-center">
            {(Object.keys(CHECK_LABELS) as CheckId[]).map((k) => (
              <li key={k} className="rounded-lg bg-slate-800/70 py-2" title={CHECK_LABELS[k].from}>
                <span className="block text-xs text-slate-400">{CHECK_LABELS[k].label}</span>
                <span className="font-display text-lg font-bold">+{hero.checks[k] + hero.mods.luck}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3">
          <h3 className="font-semibold text-white">Gear</h3>
          {SLOTS.map((slot) => (
            <GearSlot key={slot} hero={hero} slot={slot} save={save} update={update} locked={locked} />
          ))}
          {locked && <p className="text-sm text-amber-200">Gear is locked until your quest is over.</p>}
        </section>

        {hero.card.abilities.length > 0 && (
          <section>
            <h3 className="mb-2 font-semibold text-white">Badges</h3>
            <ul className="space-y-1.5 text-sm">
              {hero.card.abilities.map((a) => (
                <li key={a.id}>
                  <span className="font-semibold text-slate-100">{a.label}</span> <span className="text-slate-300">{BADGE_MODS[a.id]?.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-2 font-semibold text-white">Their story so far</h3>
          <ol className="space-y-1.5 text-sm text-slate-300">
            <li className={hero.level >= PATH_LEVEL ? 'text-slate-100' : ''}>
              Level {PATH_LEVEL}: choose a path ({hero.cls.paths.map((p) => p.name).join(' or ')}).{hero.path ? ` They chose ${hero.path.name}.` : ''}
            </li>
            <li className={hero.ascended ? 'text-amber-200' : ''}>
              Level {ASCEND_LEVEL}: ascend{hero.path ? ` to ${hero.path.ascended}` : ''}. Needs {ASCEND_HITS} real votes on bosses you’ve beaten together ({Math.min(hero.hits, ASCEND_HITS)} of {ASCEND_HITS}).
            </li>
          </ol>
        </section>

        <Link href={`/dreps/${hero.id}`} className={`${btn.line} w-full`}>
          See their real record
        </Link>
      </div>
    </Sheet>
  );
}
