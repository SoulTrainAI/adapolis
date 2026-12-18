'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpCircle, Check, Dices, DoorOpen, Lock, Tent } from 'lucide-react';
import { PATH_LEVEL } from '@/lib/govlins/classes';
import { eventById } from '@/lib/govlins/events';
import { FOES } from '@/lib/govlins/foes';
import { CHECK_LABELS, type Hero } from '@/lib/govlins/hero';
import { itemById } from '@/lib/govlins/items';
import { QUESTS, checkBonus, floorOf, questById, roomsIn, type EventResult, type Run } from '@/lib/govlins/quest';
import { GovlinHead } from './Art';
import { BattleView } from './BattleView';
import { ROOM_ICONS, ROOM_TEXT } from './icons';
import { Bar, ItemLine, Portrait, btn, hpColor } from './parts';
import type { Govlins } from './useGovlins';

const panel = 'rounded-2xl border border-slate-700 bg-slate-900 p-4 sm:p-6';

function QuestList({ game, goParty }: { game: Govlins; goParty: () => void }) {
  const { save, party } = game;
  const level = party.length ? Math.round(party.reduce((s, h) => s + h.level, 0) / party.length) : 1;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold">Quests</h2>
        <p className="max-w-3xl text-slate-300">Six rooms, with a king in the last one. Your heroes keep their wounds from room to room. Walk out early and you keep what you found. Fall, and you keep only the XP.</p>
      </div>
      {(party.length === 0 || game.overBudget) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/40 p-4">
          <p className="flex-1 text-sm text-amber-100">{party.length === 0 ? 'Nobody goes down there alone. Build a party first.' : 'Your party is over the star budget. Fix it on the Party tab first.'}</p>
          <button type="button" className={btn.gold} onClick={goParty}>
            {party.length === 0 ? 'Build a party' : 'Fix the party'}
          </button>
        </div>
      )}
      <QuestNotice game={game} />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {QUESTS.map((q) => {
          const locked = q.needs !== null && !save.clears[q.needs];
          const clears = save.clears[q.id] ?? 0;
          return (
            <li key={q.id} className={`flex flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 ${locked ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-4 bg-[radial-gradient(90%_120%_at_20%_0%,#1c4f55_0%,#123338_60%,#0f1b2b_100%)] p-4">
                <GovlinHead kind={q.king} className={`h-20 w-24 shrink-0 ${locked ? 'brightness-0' : ''}`} />
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-white">{q.name}</h3>
                  <p className={`text-sm ${level + 1 < q.level && !locked ? 'text-amber-200' : 'text-slate-300'}`}>Suggested level {q.level}</p>
                </div>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <p className="text-slate-200">{q.blurb}</p>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-slate-300">
                    {locked ? (
                      <span className="flex items-center gap-1.5">
                        <Lock className="h-4 w-4" aria-hidden /> Finish {questById(q.needs!).name} first
                      </span>
                    ) : q.endless ? (
                      save.depth ? `Deepest: ${save.depth} rooms` : 'No record yet'
                    ) : clears ? (
                      <span className="flex items-center gap-1.5 text-emerald-300">
                        <Check className="h-4 w-4" aria-hidden /> Cleared {clears === 1 ? 'once' : `${clears} times`}
                      </span>
                    ) : (
                      'Not cleared yet'
                    )}
                  </p>
                  {!locked && (
                    <button type="button" className={btn.gold} disabled={party.length === 0 || game.overBudget} onClick={() => void game.begin(q.id)}>
                      Enter
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function QuestNotice({ game }: { game: Govlins }) {
  if (game.questError)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-100">
        <p className="flex-1">{game.questError}</p>
        {game.retrySettle && (
          <button type="button" className={btn.line} onClick={game.retrySettle}>
            Try again
          </button>
        )}
      </div>
    );
  if (game.settling) return <p className="text-sm text-slate-300">Checking your quest…</p>;
  if (game.run && !game.checked && game.signedIn) return <p className="text-sm text-slate-400">This quest isn’t being checked, so it won’t count toward your cards.</p>;
  if (game.run && game.checked) return <p className="text-sm text-slate-400">Checked quest: when it ends, the server replays your moves, then the XP counts toward your cards.</p>;
  return null;
}

function PartyStrip({ run, party }: { run: Run; party: Hero[] }) {
  return (
    <ul className="grid grid-cols-5 gap-2">
      {party.map((h) => {
        const hp = run.hp[h.id] ?? 0;
        return (
          <li key={h.id} className="min-w-0">
            <Portrait card={h.card} className={`aspect-square w-full rounded-lg ${hp <= 0 ? 'opacity-40 grayscale' : ''}`} />
            <p className="mt-1 truncate text-xs text-slate-200 sm:text-sm">{h.name}</p>
            <Bar value={hp} max={h.stats.hp} color={hpColor(hp, h.stats.hp)} label={`${h.name} hit points`} />
            <p className="mt-0.5 text-xs text-slate-300">
              {hp} / {h.stats.hp}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

const chance = (bonus: number, dc: number) => {
  let n = 1;
  for (let r = 2; r < 20; r++) if (r + bonus >= dc) n++;
  return n * 5;
};

function D20({ result }: { result: EventResult }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? result.roll : 1);
  const [done, setDone] = useState(Boolean(reduce));
  useEffect(() => {
    if (reduce) return;
    let n = 0;
    const t = window.setInterval(() => {
      n++;
      if (n >= 14) {
        window.clearInterval(t);
        setShown(result.roll);
        setDone(true);
      } else setShown(1 + Math.floor(Math.random() * 20));
    }, 70);
    return () => window.clearInterval(t);
  }, [result, reduce]);
  return (
    <div className="flex flex-col items-center gap-2">
      <motion.div animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 1, ease: 'easeOut' }} className="relative h-28 w-28">
        <svg viewBox="0 0 120 120" className="absolute inset-0" aria-hidden>
          <path d="M60 4 110 32v56L60 116 10 88V32z" fill={done ? (result.won ? '#0f5b4b' : '#7a231d') : '#42238A'} />
          <path d="M60 4 110 32 60 26 10 32zM10 88l20-14L10 32zM110 88 90 74l20-42zM60 116 30 74h60z" fill="#fff" opacity=".1" />
          <path d="M60 26 30 74h60z" fill="#fff" opacity=".14" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center pt-1 font-display text-3xl font-black text-white">{shown}</span>
      </motion.div>
      <p className="min-h-[1.5rem] text-sm text-slate-200" role="status">
        {done ? `${result.roll} + ${result.bonus} = ${result.roll + result.bonus}, needed ${result.dc}.${result.roll === 20 ? ' A natural 20 always works.' : result.roll === 1 ? ' A natural 1 never does.' : ''}` : 'Rolling…'}
      </p>
    </div>
  );
}

function EventRoom({ run, party, onTry, onNext }: { run: Run; party: Hero[]; onTry: (option: number, heroId: string) => void; onNext: () => void }) {
  const scene = run.scene.at === 'event' ? run.scene : null;
  const [option, setOption] = useState<number | null>(null);
  if (!scene) return null;
  const e = eventById(scene.event);
  const tierDc = (questById(run.quest).tier - 1) * 2;
  if (scene.result) {
    const item = scene.result.item ? itemById(scene.result.item) : null;
    return (
      <div className={`${panel} space-y-4 text-center`}>
        <D20 result={scene.result} />
        <p className="font-display text-xl font-bold text-white">{scene.result.won ? 'It worked' : 'It did not work'}</p>
        <p className="mx-auto max-w-md text-slate-200">{scene.result.text}</p>
        {item && (
          <div className="mx-auto max-w-md rounded-xl border border-slate-700 p-4 text-left">
            <ItemLine item={item} />
          </div>
        )}
        <button type="button" className={btn.gold} onClick={onNext}>
          Move on
        </button>
      </div>
    );
  }
  const o = option === null ? null : e.options[option];
  return (
    <div className={`${panel} space-y-4`}>
      <div>
        <h3 className="font-display text-2xl font-bold text-white">{e.title}</h3>
        <p className="mt-1 text-slate-200">{e.text}</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {e.options.map((x, i) => (
          <button key={x.label} type="button" aria-pressed={option === i} onClick={() => setOption(i)} className={`min-h-[64px] rounded-lg border-2 p-3 text-left ${option === i ? 'border-amber-400 bg-amber-400/10' : 'border-slate-700 hover:border-slate-500'}`}>
            <span className="block font-semibold text-white">{x.label}</span>
            <span className="block text-sm text-violet-200">
              {CHECK_LABELS[x.check].label} check, {x.dc + tierDc} or more
            </span>
          </button>
        ))}
      </div>
      {o && (
        <div>
          <p className="mb-2 text-sm text-slate-300">Who tries it?</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {party
              .slice()
              .sort((a, b) => checkBonus(b, o.check) - checkBonus(a, o.check))
              .map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => onTry(option!, h.id)} className="flex min-h-[52px] w-full items-center gap-3 rounded-lg border border-slate-700 p-2 text-left hover:border-amber-400">
                    <Portrait card={h.card} className="h-10 w-10 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1 truncate text-white">{h.name}</span>
                    <span className="text-sm text-slate-300">
                      d20 + {checkBonus(h, o.check)} · {chance(checkBonus(h, o.check), o.dc + tierDc)}%
                    </span>
                    <Dices className="h-4 w-4 text-amber-300" aria-hidden />
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Over({ game, run, onClose, goParty }: { game: Govlins; run: Run; onClose: () => void; goParty: () => void }) {
  const won = run.scene.at === 'over' && run.scene.won;
  const q = questById(run.quest);
  const unlocked = won ? QUESTS.find((x) => x.needs === q.id && game.save.clears[q.id] === 1) : null;
  const grown = game.party.map((h) => ({ h, from: game.before.find((b) => b.id === h.id)?.level ?? h.level }));
  const found = won ? Array.from(new Set(run.found)).map(itemById).filter((i) => i !== null) : [];
  return (
    <div className={`${panel} space-y-5`}>
      <QuestNotice game={game} />
      <div className="flex items-center gap-4">
        <GovlinHead kind={q.king} mood={won ? 'ko' : 'sly'} className="h-24 w-28 shrink-0" />
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{won ? `${q.name} is clear` : q.endless ? `${run.step} rooms deep` : 'The party falls'}</h2>
          <p className="text-slate-200">{won ? `${FOES[q.king].name} will be asleep for a while.` : `The govlins kept ${run.found.length ? 'what you found' : 'the place'}, but not what your heroes learned.`}</p>
        </div>
      </div>
      <ul className="space-y-2">
        {grown.map(({ h, from }) => (
          <li key={h.id} className="flex items-center gap-3">
            <Portrait card={h.card} className="h-10 w-10 shrink-0 rounded-md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-white">{h.name}</span>
              <span className="block text-sm text-slate-300">
                +{Math.round(run.xp * (1 + h.mods.xp / 100))} XP
              </span>
            </span>
            {h.level > from && (
              <span className="flex items-center gap-1 text-sm font-semibold text-amber-300">
                <ArrowUpCircle className="h-4 w-4" aria-hidden /> Level {h.level}
              </span>
            )}
          </li>
        ))}
      </ul>
      {found.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-white">Brought home</h3>
          {found.map((i) => (
            <ItemLine key={i!.id} item={i!} rank={game.save.items[i!.id]?.rank ?? 1} />
          ))}
        </div>
      )}
      {unlocked && <p className="rounded-lg bg-violet-950/60 p-3 text-violet-100">New quest open: {unlocked.name}</p>}
      {grown.some(({ h }) => h.canChoosePath) && <p className="text-amber-200">Someone reached level {PATH_LEVEL}. They’re ready to choose a path.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn.gold} onClick={onClose} disabled={game.settling}>
          Back to quests
        </button>
        <button
          type="button"
          className={btn.line}
          disabled={game.settling}
          onClick={() => {
            onClose();
            goParty();
          }}
        >
          {found.length ? 'Hand out the gear' : 'See the party'}
        </button>
      </div>
    </div>
  );
}

export function QuestTab({ game, goParty }: { game: Govlins; goParty: () => void }) {
  const { run, leave, step } = game;
  const party = game.runHeroes;
  const heroes = useMemo(() => new Map(party.map((h) => [h.id, h])), [party]);
  const [asking, setAsking] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const at = run?.scene.at;
  const mounted = useRef(false);
  // Keep the action on screen: on a phone each new room would otherwise open half hidden.
  useEffect(() => {
    if (mounted.current && at) top.current?.scrollIntoView({ block: 'start' });
    mounted.current = true;
  }, [at, run?.step]);
  if (!run) return <QuestList game={game} goParty={goParty} />;
  if (party.length === 0) return <p className="text-slate-400">{game.cardsLoaded ? 'Your heroes couldn’t be loaded. Refresh to try again.' : 'Finding your party…'}</p>;
  if (run.scene.at === 'over') return (
      <div ref={top} className="scroll-mt-20">
        <Over game={game} run={run} onClose={game.closeRun} goParty={goParty} />
      </div>
    );

  const q = questById(run.quest);
  const s = run.scene;
  const total = roomsIn(q);
  return (
    <div ref={top} className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold">{q.name}</h2>
          <p className="text-sm text-slate-300">
            {total ? `Room ${Math.min(total, run.step + 1)} of ${total}` : `Floor ${floorOf(run.step)}, room ${run.step + 1}`} · {run.xp} XP · {run.found.length} {run.found.length === 1 ? 'item' : 'items'}
          </p>
        </div>
        {asking ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={btn.line}
              onClick={() => {
                setAsking(false);
                leave();
              }}
            >
              {s.at === 'battle' ? 'Run, and drop the loot' : 'Leave with the loot'}
            </button>
            <button type="button" className={btn.quiet} onClick={() => setAsking(false)}>
              Stay
            </button>
          </div>
        ) : (
          <button type="button" className={btn.quiet} onClick={() => setAsking(true)}>
            <DoorOpen className="h-4 w-4" aria-hidden /> Leave quest
          </button>
        )}
      </div>

      <QuestNotice game={game} />
      {s.at === 'doors' && (
        <div className={`${panel} space-y-4`}>
          <p className="font-semibold text-white">{s.doors.length === 1 ? 'One way forward.' : 'Two doors. Pick one.'}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {s.doors.map((d) => {
              const Icon = ROOM_ICONS[d];
              return (
                <button key={d} type="button" onClick={() => step({ t: 'enter', room: d })} className="flex items-center gap-4 rounded-xl border-2 border-slate-700 bg-slate-950/60 p-4 text-left transition hover:border-amber-400">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-t-full bg-[#123338] text-amber-300">
                    <Icon className="h-7 w-7" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-display text-lg font-bold text-white">{ROOM_TEXT[d].name}</span>
                    <span className="block text-sm text-slate-300">{ROOM_TEXT[d].hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {s.at === 'battle' && <BattleView battle={s.battle} heroes={heroes} onMove={(m) => step({ t: 'move', move: m })} onDone={() => step({ t: 'finish' })} />}

      {s.at === 'spoils' && (
        <div className={`${panel} space-y-4`}>
          <h3 className="font-display text-2xl font-bold text-white">{s.room === 'king' ? `${FOES[q.king].name} is beaten` : 'The room is quiet'}</h3>
          <p className="text-slate-200">+{s.xp} XP for everyone{s.item ? ', and they dropped something.' : '. Nothing worth carrying.'}</p>
          {s.item && itemById(s.item) && <ItemLine item={itemById(s.item)!} rank={(game.save.items[s.item]?.rank ?? 0) + 1 > 1 ? Math.min(3, (game.save.items[s.item]?.rank ?? 0) + 1) : 1} />}
          <button type="button" className={btn.gold} onClick={() => step({ t: 'on' })}>
            {s.room === 'king' && !q.endless ? 'Go home' : 'Onward'}
          </button>
        </div>
      )}

      {s.at === 'treasure' && (
        <div className={`${panel} space-y-4`}>
          <div>
            <h3 className="font-display text-2xl font-bold text-white">Take one</h3>
            <p className="text-slate-300">The other one’s chained down.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {s.options.map((id) => {
              const item = itemById(id);
              const own = game.save.items[id];
              return item ? (
                <button key={id} type="button" onClick={() => step({ t: 'take', id })} className="rounded-xl border-2 border-slate-700 p-4 text-left transition hover:border-amber-400">
                  <ItemLine item={item} rank={Math.min(3, (own?.rank ?? 0) + 1)}>
                    {own && <p className="mt-1 text-sm text-amber-200">{own.rank >= 3 ? 'You have this at its best already' : 'You have one. This makes it stronger'}</p>}
                  </ItemLine>
                </button>
              ) : null;
            })}
          </div>
        </div>
      )}

      {s.at === 'event' && <EventRoom key={run.step} run={run} party={party} onTry={(o, heroId) => step({ t: 'try', option: o, heroId })} onNext={() => step({ t: 'on' })} />}

      {s.at === 'camp' && (
        <div className={`${panel} space-y-4 text-center`}>
          <Tent className="mx-auto h-16 w-16 text-amber-300" aria-hidden />
          <h3 className="font-display text-2xl font-bold text-white">You make camp</h3>
          <p className="text-slate-200">{s.healed > 0 ? `The party heals ${s.healed} HP between them.` : 'Nobody was hurt. Good soup, though.'} Something very large is snoring next door.</p>
          <button type="button" className={btn.gold} onClick={() => step({ t: 'on' })}>
            Break camp
          </button>
        </div>
      )}

      {s.at !== 'battle' && <PartyStrip run={run} party={party} />}
    </div>
  );
}
