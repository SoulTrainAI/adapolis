'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Ban, Hourglass, Moon, Shield, Swords, UserPlus, Wind, Crosshair } from 'lucide-react';
import { DEADLINE_ROUND, blocked, type Battle, type Fighter, type Foe, type Hit } from '@/lib/govlins/battle';
import { FOES } from '@/lib/govlins/foes';
import type { Hero } from '@/lib/govlins/hero';
import { GovlinHead } from './Art';
import { CLASS_ICONS } from './icons';
import { Bar, Portrait, Stars, btn, frameFor, hpColor } from './parts';

export type Move = { type: 'strike' | 'skill'; heroId: string; foeKey?: string } | { type: 'end' };

const HIT_STYLE: Record<Hit['kind'], string> = {
  hurt: 'text-red-300', crit: 'text-amber-300 text-3xl', heal: 'text-emerald-300', guard: 'text-sky-300', ko: 'text-slate-200', up: 'text-emerald-300',
};
const hitText = (h: Hit) => (h.kind === 'ko' ? 'Out!' : h.kind === 'up' ? 'Back up!' : h.kind === 'guard' ? (h.amount ? `+${h.amount}` : 'Blocked') : h.kind === 'heal' ? `+${h.amount}` : `−${h.amount}`);

/** Numbers that pop off whoever was just hit. */
function Pops({ battle, on }: { battle: Battle; on: string }) {
  const reduce = useReducedMotion();
  const hits = battle.last.hits.filter((h) => h.on === on);
  return (
    <span className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center" aria-hidden>
      <AnimatePresence>
        {hits.map((h, i) => (
          <motion.span
            key={`${battle.last.n}-${i}`}
            className={`absolute whitespace-nowrap font-display text-2xl font-black [text-shadow:0_2px_4px_rgb(0_0_0/0.9)] ${HIT_STYLE[h.kind]}`}
            initial={{ opacity: 0, y: 14, scale: 0.6 }}
            animate={{ opacity: [0, 1, 1, 0], y: reduce ? 0 : -26, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, delay: i * 0.28, times: [0, 0.15, 0.7, 1] }}
          >
            {hitText(h)}
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  );
}

function IntentLine({ foe, heroes }: { foe: Foe; heroes: Map<string, Hero> }) {
  const { kind, damage, target } = foe.intent;
  const who = target ? heroes.get(target)?.name : null;
  const row = 'flex items-center justify-center gap-1 text-xs leading-tight sm:text-sm';
  if (kind === 'nap') return <span className={`${row} text-slate-400`}><Moon className="h-3.5 w-3.5 shrink-0" aria-hidden /> Asleep</span>;
  if (kind === 'snared') return <span className={`${row} text-emerald-300`}><Ban className="h-3.5 w-3.5 shrink-0" aria-hidden /> Snared</span>;
  if (kind === 'call') return <span className={`${row} text-violet-200`}><UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden /> Calling help</span>;
  if (kind === 'spread') return <span className={`${row} text-red-200`}><Wind className="h-3.5 w-3.5 shrink-0" aria-hidden /> {damage} to all</span>;
  return (
    <span className={`${row} min-w-0 text-red-200`}>
      <Swords className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="shrink-0 font-semibold">{damage}</span> <span className="truncate">{who}</span>
    </span>
  );
}

function FoeView({ foe, battle, heroes, aimed, onHit }: { foe: Foe; battle: Battle; heroes: Map<string, Hero>; aimed: boolean; onHit: () => void }) {
  const reduce = useReducedMotion();
  const def = FOES[foe.kind];
  const struck = battle.last.hits.some((h) => h.on === foe.key && h.kind !== 'ko');
  const big = def.trait === 'king' || foe.kind === 'chief';
  const down = foe.hp <= 0;
  return (
    <motion.button
      type="button"
      layout={!reduce}
      onClick={onHit}
      disabled={down || !aimed}
      animate={{ opacity: down ? 0.25 : 1 }}
      aria-label={`${def.name}, ${foe.hp} of ${foe.maxHp} HP. ${def.hint}.${aimed ? ' Attack' : ''}`}
      className={`relative flex min-w-0 flex-col items-center rounded-xl border-2 px-1.5 pb-2 pt-3 transition-colors ${big ? 'w-40 sm:w-48' : 'w-[calc(33.333%-0.25rem)] max-w-[6.6rem] sm:w-36 sm:max-w-none'} ${aimed && !down ? 'cursor-crosshair border-amber-400/70 bg-amber-400/10 hover:bg-amber-400/20' : 'border-transparent'}`}
    >
      <Pops battle={battle} on={foe.key} />
      <motion.span key={`${foe.key}-${struck ? battle.last.n : 0}`} animate={struck && !reduce ? { x: [0, -9, 8, -5, 0] } : {}} transition={{ duration: 0.35 }} className="block w-full">
        <GovlinHead kind={foe.kind} mood={down ? 'ko' : struck ? 'caught' : 'sly'} className={`mx-auto ${big ? 'h-24 sm:h-28' : 'h-16 sm:h-20'} w-full`} />
      </motion.span>
      <span className="mt-1 w-full truncate text-center text-sm font-semibold text-white">{def.name}</span>
      <span className="my-1 block w-full">
        <Bar value={foe.hp} max={foe.maxHp} color="bg-red-500" label={`${def.name} hit points`} />
      </span>
      <span className="text-xs text-slate-300">
        {foe.hp} / {foe.maxHp}
      </span>
      <span className="mt-0.5 block h-4 w-full sm:h-5">{!down && <IntentLine foe={foe} heroes={heroes} />}</span>
    </motion.button>
  );
}

function FighterView({ f, hero, battle, selected, threat, onSelect }: { f: Fighter; hero: Hero; battle: Battle; selected: boolean; threat: number; onSelect: () => void }) {
  const reduce = useReducedMotion();
  const down = f.hp <= 0;
  const bitten = battle.last.hits.some((h) => h.on === f.id && h.kind === 'hurt');
  const canAct = !blocked(battle, hero, 'strike') || !blocked(battle, hero, 'skill');
  const Icon = CLASS_ICONS[hero.cls.id];
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      disabled={down}
      aria-pressed={selected}
      aria-label={`${hero.name}, ${hero.title}, ${f.hp} of ${f.maxHp} HP${f.guard ? `, ${f.guard} guard` : ''}${down ? ', knocked out' : f.acted ? ', has acted' : ''}`}
      animate={bitten && !reduce ? { x: [0, 6, -6, 3, 0] } : { x: 0 }}
      transition={{ duration: 0.35 }}
      className={`relative min-w-0 rounded-xl border-2 bg-slate-900 p-1 text-left transition sm:p-1.5 ${selected ? 'border-amber-400 ring-2 ring-amber-400/40' : frameFor(hero)} ${down ? 'opacity-40 grayscale' : !canAct ? 'opacity-70' : ''}`}
    >
      <Pops battle={battle} on={f.id} />
      <span className="relative block">
        <Portrait card={hero.card} className="aspect-square w-full rounded-lg" />
        <Icon className="absolute bottom-1 left-1 h-5 w-5 rounded bg-slate-950/80 p-0.5 text-violet-200" aria-hidden />
        {f.guard > 0 && (
          <span className="absolute right-1 top-1 flex items-center gap-0.5 rounded bg-sky-950/90 px-1 text-xs font-bold text-sky-200">
            <Shield className="h-3 w-3" aria-hidden />
            {f.guard}
          </span>
        )}
        {f.acted && !down && <span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-slate-950/80 py-0.5 text-center text-xs text-slate-300">Done</span>}
      </span>
      <span className="mt-1 block truncate text-xs font-semibold text-white sm:text-sm">{hero.name}</span>
      <Bar value={f.hp} max={f.maxHp} color={hpColor(f.hp, f.maxHp)} label={`${hero.name} hit points`} className="my-0.5" />
      <span className="flex justify-between text-xs text-slate-300">
        <span>{f.hp}</span>
        {threat > 0 && !down && <span className="text-red-300">−{threat}</span>}
      </span>
    </motion.button>
  );
}

export function BattleView({ battle, heroes, onMove, onDone }: { battle: Battle; heroes: Map<string, Hero>; onMove: (m: Move) => void; onDone: () => void }) {
  const ready = useMemo(() => battle.fighters.filter((f) => { const h = heroes.get(f.id); return h && (!blocked(battle, h, 'strike') || !blocked(battle, h, 'skill')); }), [battle, heroes]);
  const [picked, setPicked] = useState<string | null>(null);
  const [move, setMove] = useState<'strike' | 'skill'>('strike');

  const selected = picked && ready.some((f) => f.id === picked) ? picked : ready[0]?.id ?? null;
  const hero = selected ? heroes.get(selected) ?? null : null;
  const chosen = hero && move === 'skill' && !blocked(battle, hero, 'skill') ? 'skill' : hero && blocked(battle, hero, 'strike') && hero.cls.skill.aim === 'foe' ? 'skill' : 'strike';
  useEffect(() => setMove('strike'), [selected]);

  const aiming = hero !== null && !battle.outcome && !blocked(battle, hero, chosen);
  const threats = new Map<string, number>();
  for (const foe of battle.foes) {
    if (foe.hp <= 0) continue;
    const add = (id: string) => threats.set(id, (threats.get(id) ?? 0) + Math.max(0, foe.intent.damage - (heroes.get(id)?.mods.armor ?? 0)));
    if (foe.intent.kind === 'bite' && foe.intent.target) add(foe.intent.target);
    if (foe.intent.kind === 'spread') battle.fighters.forEach((f) => f.hp > 0 && add(f.id));
  }
  const strike = hero ? hero.stats.attack + (battle.round === 1 ? hero.mods.opener : 0) + (battle.anthem && battle.anthem.by !== hero.id ? battle.anthem.power : 0) : 0;
  const strikeOff = hero ? blocked(battle, hero, 'strike') : null;
  const skillOff = hero ? blocked(battle, hero, 'skill') : null;

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-slate-700 bg-[radial-gradient(90%_70%_at_50%_0%,#1c4f55_0%,#123338_45%,#0b1424_100%)] px-2 py-4">
        <div className="mb-2 flex items-center justify-between px-2 text-sm">
          <span className="font-semibold text-white">Round {battle.round}</span>
          {battle.round >= DEADLINE_ROUND - 2 && !battle.outcome && (
            <span className="flex items-center gap-1 text-amber-200">
              <Hourglass className="h-4 w-4" aria-hidden /> {battle.round >= DEADLINE_ROUND ? 'Deadline! Bites get worse every round' : 'The deadline is close'}
            </span>
          )}
        </div>
        <div className="flex min-h-[11rem] flex-wrap items-end justify-center gap-1 sm:gap-3">
          {battle.foes
            .filter((f) => f.hp > 0 || battle.last.hits.some((h) => h.on === f.key))
            .map((foe) => (
              <FoeView key={foe.key} foe={foe} battle={battle} heroes={heroes} aimed={aiming} onHit={() => hero && onMove({ type: chosen, heroId: hero.id, foeKey: foe.key })} />
            ))}
        </div>
      </div>

      <p className="min-h-[2.75rem] rounded-lg bg-slate-900 px-3 py-2.5 text-sm text-slate-200" role="status" aria-live="polite">
        {battle.last.text || 'They haven’t seen you yet. Tap a hero, then a govlin.'}
      </p>

      <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
        {battle.fighters.map((f) => {
          const h = heroes.get(f.id);
          return h ? <FighterView key={f.id} f={f} hero={h} battle={battle} selected={selected === f.id && !battle.outcome} threat={Math.max(0, (threats.get(f.id) ?? 0) - f.guard)} onSelect={() => setPicked(f.id)} /> : null;
        })}
      </div>

      {battle.outcome ? (
        <button type="button" className={`${btn.gold} w-full`} onClick={onDone} autoFocus>
          {battle.outcome === 'won' ? 'You won. See what they dropped' : 'The party falls. Carry them home'}
        </button>
      ) : (
        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold text-white">{hero ? hero.name : 'Nobody left to act'}</p>
            <Stars n={battle.stars} of={battle.maxStars} className="text-lg" />
          </div>
          {hero && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={strikeOff !== null}
                aria-pressed={chosen === 'strike'}
                onClick={() => setMove('strike')}
                className={`min-h-[64px] rounded-lg border-2 p-2 text-left disabled:opacity-40 ${chosen === 'strike' && !strikeOff ? 'border-amber-400 bg-amber-400/10' : 'border-slate-700'}`}
              >
                <span className="flex items-center justify-between font-semibold text-white">
                  Strike <Stars n={hero.stats.cost} className="text-xs" />
                </span>
                <span className="block text-sm text-slate-300">{strikeOff ?? `${strike} + d${hero.stats.die} damage`}</span>
              </button>
              <button
                type="button"
                disabled={skillOff !== null}
                aria-pressed={chosen === 'skill'}
                onClick={() => (hero.cls.skill.aim === 'none' ? onMove({ type: 'skill', heroId: hero.id }) : setMove('skill'))}
                className={`min-h-[64px] rounded-lg border-2 p-2 text-left disabled:opacity-40 ${chosen === 'skill' ? 'border-amber-400 bg-amber-400/10' : 'border-violet-700 bg-violet-950/40'}`}
              >
                <span className="flex items-center justify-between gap-1 font-semibold text-white">
                  <span className="truncate">{hero.cls.skill.name}</span> <Stars n={hero.cls.skill.cost} className="text-xs" />
                </span>
                <span className="block text-sm text-slate-300">{skillOff ?? hero.cls.skill.text(hero.skillPower)}</span>
              </button>
            </div>
          )}
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm text-slate-300">
              {aiming ? (
                <>
                  <Crosshair className="h-4 w-4 shrink-0 text-amber-300" aria-hidden /> Tap a govlin to attack
                </>
              ) : (
                'Heroes who rest raise their guard'
              )}
            </p>
            <button type="button" className={ready.length ? btn.line : btn.gold} onClick={() => onMove({ type: 'end' })}>
              End round
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
