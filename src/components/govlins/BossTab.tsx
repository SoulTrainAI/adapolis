'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Clock, Package } from 'lucide-react';
import { BEASTS } from '@/lib/govlins/beasts';
import { BOSS_XP, raid, type Boss, type Raid } from '@/lib/govlins/boss';
import { relicFor, MAX_RANK } from '@/lib/govlins/items';
import { ASCEND_HITS } from '@/lib/govlins/classes';
import { POINT_RULES } from '@/lib/season/points';
import { Beast } from './Art';
import { Bar, ItemLine, Portrait, Sheet, btn } from './parts';
import type { Govlins } from './useGovlins';

const GROUND: Record<Boss['beast'], string> = {
  dragon: 'from-[#3A1710]', sphinx: 'from-[#3b2a0a]', hydra: 'from-[#0d3327]', golem: 'from-[#262f42]', cerberus: 'from-[#241450]', phoenix: 'from-[#451319]', kraken: 'from-[#11244d]',
};

function closes(boss: Boss, epoch: number): string {
  if (!boss.open) return 'Voting is closed';
  if (boss.ends_epoch === null) return 'Open for voting';
  const left = Math.max(0, boss.ends_epoch - epoch);
  return left === 0 ? 'Last epoch to vote' : `About ${left * 5} days left to vote`;
}

function BossCard({ boss, epoch, r, looted, opening, onLoot }: { boss: Boss; epoch: number; r: Raid; looted: boolean; opening: boolean; onLoot: () => void }) {
  const b = BEASTS[boss.beast];
  const missing = r.blows.filter((x) => !x.vote).length;
  return (
    <li className={`min-w-0 overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-b ${GROUND[boss.beast]} to-slate-900 to-60%`}>
      <div className="flex items-center gap-4 p-4">
        <Beast id={boss.beast} className={`h-24 w-24 shrink-0 ${r.state === 'slain' ? 'opacity-40 grayscale' : ''}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-200">
            {b.name} · {b.action}
          </p>
          <h3 className="line-clamp-3 break-words font-display text-lg font-bold leading-snug text-white">{boss.title}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
            <Clock className="h-4 w-4 shrink-0" aria-hidden /> {closes(boss, epoch)}
          </p>
        </div>
      </div>
      <div className="space-y-3 px-4 pb-4">
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-semibold text-white">{r.state === 'slain' ? 'Beaten' : r.state === 'escaped' ? 'Got away at the deadline' : 'Still standing'}</span>
            <span className="text-slate-300">
              {r.left} of {r.hp} HP
            </span>
          </div>
          <Bar value={r.left} max={r.hp} color="bg-red-500" label={`${b.name} hit points`} className="!h-3" />
        </div>
        <ul className="space-y-1.5">
          {r.blows.map((x) => (
            <li key={x.hero.id} className="flex items-center gap-2.5 text-sm">
              <Portrait card={x.hero.card} className={`h-8 w-8 shrink-0 rounded-md ${x.vote ? '' : 'opacity-50 grayscale'}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-slate-100">{x.hero.name}</span>
                <span className="block text-slate-400">
                  {x.vote
                    ? [`vote ${POINT_RULES.vote}`, x.vote.early ? `early ${POINT_RULES.early}` : null, x.vote.quality ? `reasons ${x.vote.quality}` : null, x.level ? `level ${x.level}` : null, `d${x.hero.base.die} rolled ${x.roll}`].filter(Boolean).join(' + ')
                    : boss.open
                      ? 'Hasn’t voted yet'
                      : 'Didn’t vote'}
                </span>
              </span>
              <span className={`font-display text-lg font-bold ${x.vote ? 'text-amber-300' : 'text-slate-500'}`}>{x.vote ? `−${x.damage}` : '0'}</span>
            </li>
          ))}
        </ul>
        {r.state === 'standing' && missing > 0 && (
          <p className="text-sm text-slate-300">
            Waiting on {missing} {missing === 1 ? 'hero' : 'heroes'}. Every real vote lands, whichever way it goes.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {r.state === 'slain' &&
            (looted ? (
              <span className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-emerald-300">
                <Check className="h-4 w-4" aria-hidden /> Chest opened
              </span>
            ) : (
              <button type="button" className={btn.gold} onClick={onLoot} disabled={opening}>
                <Package className="h-4 w-4" aria-hidden /> {opening ? 'Opening…' : 'Open the chest'}
              </button>
            ))}
          {boss.open && (
            <Link href="/hot-topics" className={btn.line}>
              Read the debate
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

export function BossTab({ game, goParty }: { game: Govlins; goParty: () => void }) {
  const { bosses, bossError, party, save } = game;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [chest, setChest] = useState<{ boss: Boss; heroes: string[]; rank: number } | null>(null);
  const loot = (boss: Boss, r: Raid) => {
    const item = relicFor(boss.beast);
    const heroes = r.blows.filter((x) => x.vote).map((x) => x.hero.name);
    const rank = Math.min(MAX_RANK, (save.items[item.id]?.rank ?? 0) + 1);
    setError(null);
    setBusy(boss.proposal_id);
    void game.loot(boss).then((problem) => {
      setBusy(null);
      if (problem) setError(`That chest didn’t open: ${problem}`);
      else setChest({ boss, heroes, rank });
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold">Bosses</h2>
        <p className="max-w-3xl text-slate-300">
          Each one is a real governance action. Your heroes hit it when they really vote on-chain, so you can’t fight these yourself. Beat one for a relic you can’t get anywhere else.
        </p>
      </div>
      {party.length === 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/40 p-4">
          <p className="flex-1 text-sm text-amber-100">You need a party first. Then you’ll see who has already landed a hit.</p>
          <button type="button" className={btn.gold} onClick={goParty}>
            Build a party
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-100">
          {error}
        </p>
      )}
      {bossError ? (
        <p className="text-slate-300">The bosses couldn’t be loaded. Refresh to try again.</p>
      ) : !bosses ? (
        <p className="text-slate-400">Waking the bosses…</p>
      ) : bosses.bosses.length === 0 ? (
        <p className="text-slate-300">No governance actions right now. The bosses are asleep, so go questing.</p>
      ) : (
        <ul className="grid items-start grid-cols-1 gap-4 lg:grid-cols-2">
          {bosses.bosses.map((b) => (
            <BossCard key={b.proposal_id} boss={b} epoch={bosses.current_epoch} r={raid(b, party)} looted={save.looted.includes(b.proposal_id)} opening={busy === b.proposal_id} onLoot={() => loot(b, raid(b, party))} />
          ))}
        </ul>
      )}
      {chest && (
        <Sheet title={`The ${BEASTS[chest.boss.beast].name} is down`} onClose={() => setChest(null)}>
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
              <ItemLine item={relicFor(chest.boss.beast)} rank={chest.rank} />
              {chest.rank > 1 && <p className="mt-2 text-sm text-amber-200">You already had one, so it got stronger.</p>}
            </div>
            <p className="text-sm text-slate-200">
              {chest.heroes.join(', ')} earned {BOSS_XP} XP each, and one of the {ASCEND_HITS} real votes they need to ascend.
            </p>
            <button type="button" className={`${btn.gold} w-full`} onClick={() => setChest(null)}>
              Take it
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
