'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, SlidersHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import { RecentVotes } from '@/components/drep/RecentVotes';
import type { Answers, MatchResult } from '@/lib/match/score';
import { weightsFromAnswers, type WeightKey, type Weights } from '@/lib/match/weights';
import type { MatchDRep } from '@/lib/match/profiles';
import { MyDRepBadge, useMyDRep } from '@/components/auth/MyDRepBadge';
import { DRepAvatar, ResultCard } from './ResultCard';
import { TradingCard } from '@/components/cards/TradingCard';
import { placeholderCard, useCards } from '@/components/cards/useCards';
import { personalGovScore } from '@/lib/match/personal';
import { TIPS } from '@/lib/site/glossary';
import { CardFilters } from '@/components/cards/CardFilters';
import { applyFilters, DEFAULT_SPEC, type FilterSpec } from '@/lib/cards/filter';
import type { CardSummary } from '@/lib/cards/types';

/** Weights that add up a DRep's score. Power, Charisma and Decentralization are % bonuses on top. */
const ADDITIVE: WeightKey[] = ['values', 'track', 'stamina', 'xp', 'insight'];
/** Most Power or Charisma can add, at ±10 (0.25 = +25%). */
const SIZE_BONUS_MAX = 0.25;
// The list's own sorts, on top of every card stat.
const EXPLORE_DEFAULTS: FilterSpec = { ...DEFAULT_SPEC, pool: 'registered', sort: 'personal' };

// v2: tied to the quiz answers they were tuned for, so retaking the quiz resets them.
// Underdog is a Match-maker stat only, so it's filterable here and nowhere else.
const EXPLORE_OPTIONAL_STATS = ['underdog'];

const WEIGHTS_KEY = 'adapolis.explore.weights.v2';

const SLIDERS: Array<{ key: WeightKey; label: string; help: string; bipolar?: [string, string] }> = [
  { key: 'values', label: 'Values', help: 'How closely they vote the way you answered' },
  { key: 'track', label: 'Track record', help: 'GovScore: long, consistent participation' },
  { key: 'stamina', label: 'Stamina', help: 'Share of votes they showed up for' },
  { key: 'xp', label: 'XP', help: 'Total votes cast' },
  { key: 'insight', label: 'Insight', help: 'How often they explain their votes' },
  { key: 'power', label: 'Power', help: 'Bonus up to +25% by ADA delegated', bipolar: ['Smaller', 'Bigger'] },
  { key: 'charisma', label: 'Charisma', help: 'Bonus up to +25% by number of delegators', bipolar: ['Fewer', 'More'] },
  {
    key: 'decent',
    label: 'Decentralization',
    help: 'Boosts smaller DReps by their underdog bonus: at 10 they get the full bonus (up to +50%), at 0 none',
  },
];

const PRESETS: Array<{ id: string; label: string; weights: Weights; needsAnswers?: boolean }> = [
  { id: 'values', label: 'Values first', needsAnswers: true, weights: { values: 10, track: 4, stamina: 3, xp: 2, insight: 3, power: 0, charisma: 0, decent: 5 } },
  { id: 'reliable', label: 'Reliable & thoughtful', weights: { values: 0, track: 8, stamina: 6, xp: 3, insight: 8, power: 0, charisma: 0, decent: 5 } },
  { id: 'balanced', label: 'Balanced', needsAnswers: true, weights: { values: 6, track: 6, stamina: 4, xp: 3, insight: 5, power: 0, charisma: 1, decent: 5 } },
];

interface Row {
  drep: MatchDRep;
  result: MatchResult | null;
  parts: Record<WeightKey, number>;
  score: number;
  /** Share added by the Power, Charisma and Decentralization weights (0.25 = +25%). */
  bonus: number;
  bonusParts: { power: number; charisma: number; decent: number };
}

function percentiles(values: number[]): (v: number) => number {
  const sorted = values.slice().sort((a, b) => a - b);
  return (v) => {
    if (sorted.length <= 1) return 0.5;
    let lo = 0;
    while (lo < sorted.length && sorted[lo] < v) lo++;
    let hi = lo;
    while (hi < sorted.length && sorted[hi] === v) hi++;
    return (lo + Math.max(0, hi - lo - 1) / 2) / (sorted.length - 1);
  };
}

function answersKey(answers: Answers | null | undefined): string {
  const text = JSON.stringify(answers ?? null);
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return String(h);
}

function loadWeights(key: string): Weights | null {
  try {
    const raw = JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? 'null') as { key: string; weights: Weights } | null;
    return raw && raw.key === key ? raw.weights : null;
  } catch {
    return null;
  }
}

function bonusTitle(p: Row['bonusParts']): string {
  const bits = [
    p.decent >= 0.005 && `Decentralization +${Math.round(p.decent * 100)}%`,
    p.power >= 0.005 && `Power +${Math.round(p.power * 100)}%`,
    p.charisma >= 0.005 && `Charisma +${Math.round(p.charisma * 100)}%`,
  ].filter(Boolean);
  return `Bonus from your settings: ${bits.join(', ')}`;
}

export function ExploreDReps({
  dreps,
  results,
  hasAnswers,
  quickPick,
  answers,
}: {
  dreps: MatchDRep[];
  results: MatchResult[];
  hasAnswers: boolean;
  quickPick: boolean;
  answers?: Answers;
}) {
  const presets = useMemo(
    () => [{ id: 'answers', label: 'From your answers', needsAnswers: true, weights: weightsFromAnswers(answers) }, ...PRESETS],
    [answers]
  );
  const key = answersKey(answers);
  const defaultPreset = presets.find((p) => p.id === (quickPick || !hasAnswers ? 'reliable' : 'answers'))!;
  const [weights, setWeights] = useState<Weights>(defaultPreset.weights);
  const [preset, setPreset] = useState<string | null>(defaultPreset.id);
  const [showTuning, setShowTuning] = useState(false);
  const [spec, setSpec] = useState<FilterSpec>(EXPLORE_DEFAULTS);
  const [shown, setShown] = useState(10);
  const [details, setDetails] = useState<string | null>(null);
  const myDRep = useMyDRep();
  const { cards } = useCards();

  useEffect(() => {
    if (quickPick || !hasAnswers) return;
    const saved = loadWeights(key);
    if (saved) {
      setWeights({ ...defaultPreset.weights, ...saved });
      setPreset(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaultPreset follows quickPick and hasAnswers
  }, [quickPick, hasAnswers]);

  const setWeight = (key: WeightKey, value: number) => {
    const next = { ...weights, [key]: value };
    setWeights(next);
    setPreset(null);
    try {
      localStorage.setItem(WEIGHTS_KEY, JSON.stringify({ key, weights: next }));
    } catch {
      // Storage can be unavailable (private mode); tuning still works for this visit.
    }
  };

  const effective: Weights = { ...weights, values: hasAnswers ? weights.values : 0 };

  const rows = useMemo<Row[]>(() => {
    const byId = new Map(results.map((r) => [r.drep.drep_id, r]));
    const xpPct = percentiles(dreps.map((d) => d.votes_cast));
    const adaPct = percentiles(dreps.map((d) => d.ada));
    const delPct = percentiles(dreps.map((d) => d.delegators));
    const total = ADDITIVE.reduce((s, k) => s + Math.abs(effective[k] ?? 0), 0) || 1;
    const decent = Math.max(0, Math.min(10, effective.decent ?? 0)) / 10;
    // Defaults guard against a stale cached payload from before these fields existed.
    return dreps.map((raw) => {
      const drep = { ...raw, govscore: raw.govscore ?? 0, delegators: raw.delegators ?? 0, votes_eligible: raw.votes_eligible ?? 0 };
      const result = byId.get(drep.drep_id) ?? null;
      const parts: Record<WeightKey, number> = {
        values: result ? result.matchPercent / 100 : 0.5,
        track: Math.min(1, Math.max(0, drep.govscore / 100)),
        stamina: drep.participation,
        xp: xpPct(drep.votes_cast),
        insight: drep.positions.transparency?.n ? drep.positions.transparency.rate : 0,
        power: adaPct(drep.ada),
        charisma: delPct(drep.delegators),
        decent: (cards.get(drep.drep_id)?.underdog ?? 1) - 1,
      };
      let sum = 0;
      ADDITIVE.forEach((k) => {
        sum += (effective[k] ?? 0) * parts[k];
      });
      // Size is a % bonus, not points, so it can't outweigh how well a DRep does the job.
      // Positive weights favor bigger DReps (by percentile), negative favor smaller.
      const size = (k: 'power' | 'charisma') => {
        const w = Math.max(-10, Math.min(10, effective[k] ?? 0));
        return (Math.abs(w) / 10) * SIZE_BONUS_MAX * (w >= 0 ? parts[k] : 1 - parts[k]);
      };
      // Decentralization: the underdog bonus (up to +50%), scaled by how much the visitor cares.
      const bonusParts = { power: size('power'), charisma: size('charisma'), decent: decent * parts.decent };
      const bonus = bonusParts.power + bonusParts.charisma + bonusParts.decent;
      return { drep, result, parts, score: (sum / total) * 100 * (1 + bonus), bonus, bonusParts };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `effective` is derived from weights and hasAnswers
  }, [dreps, results, weights, hasAnswers, cards]);

  const ranked = useMemo(() => rows.slice().sort((a, b) => b.score - a.score), [rows]);
  const rankOf = useMemo(() => new Map(ranked.map((r, i) => [r.drep.drep_id, i + 1])), [ranked]);

  // Every DRep in the matching pool as a card, so the shared filters (class, badges, any stat) work here too.
  const cardOf = useMemo(() => {
    const m = new Map<string, CardSummary>();
    for (const r of rows) {
      m.set(
        r.drep.drep_id,
        cards.get(r.drep.drep_id) ??
          placeholderCard({ drep_id: r.drep.drep_id, name: r.drep.name, image: r.drep.image, ada: r.drep.ada, delegators: r.drep.delegators })
      );
    }
    return m;
  }, [rows, cards]);
  const rowById = useMemo(() => new Map(rows.map((r) => [r.drep.drep_id, r])), [rows]);
  const listed = useMemo(() => {
    const own = spec.sort === 'personal' || spec.sort === 'match';
    const filtered = applyFilters(Array.from(cardOf.values()), own ? { ...spec, sort: 'govscore', order: 'desc' } : spec).map((c) => rowById.get(c.drep_id)!);
    if (!own) return filtered;
    const dir = spec.order === 'asc' ? 1 : -1;
    const v = (r: Row) => (spec.sort === 'personal' ? r.score : r.result?.matchPercent ?? -1);
    return filtered.sort((a, b) => dir * (v(a) - v(b)));
  }, [cardOf, rowById, spec]);

  const mine = myDRep ? rows.find((r) => r.drep.drep_id === myDRep) : undefined;

  return (
    <div className="space-y-4">
      {myDRep && (
        <div className="rounded-xl border border-sky-800/70 bg-sky-950/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Your current DRep</p>
          {mine ? (
            <div className="mt-2 flex items-center gap-3">
              <DRepAvatar drep={mine.drep} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-white">{mine.drep.name ?? `${mine.drep.drep_id.slice(0, 18)}…`}</p>
                <p className="text-sm text-slate-300">
                  Ranked <span className="font-semibold text-white">#{rankOf.get(mine.drep.drep_id)}</span> of {rows.length} by your
                  settings
                  {mine.result && hasAnswers && (
                    <>
                      {' '}
                      · <span className="font-semibold text-white">{Math.round(mine.result.matchPercent)}%</span> values match
                    </>
                  )}
                </p>
              </div>
              <p className="text-2xl font-bold text-sky-200">{Math.round(mine.score)}</p>
            </div>
          ) : (
            <p className="mt-1 text-sm text-slate-300">
              Your wallet delegates to <span className="font-mono text-xs">{myDRep.slice(0, 20)}…</span>, which isn&apos;t in the
              matching pool: they have voted fewer than 3 times, aren&apos;t active, or have asked not to be promoted.
            </p>
          )}
          {myDRep.startsWith('drep1') && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-sky-200 hover:text-white">Their recent votes</summary>
              <div className="mt-2">
                <RecentVotes drepId={myDRep} initial={10} />
              </div>
            </details>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-400">Rank by:</span>
          {presets.filter((p) => hasAnswers || !p.needsAnswers).map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={preset === p.id}
              onClick={() => {
                setWeights(p.weights);
                setPreset(p.id);
              }}
              className={`rounded-md px-3 py-1.5 text-sm ${preset === p.id ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowTuning((v) => !v)}
            aria-expanded={showTuning}
            className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
          >
            <SlidersHorizontal size={14} /> {preset === null ? 'Custom weights' : 'Fine-tune'}
          </button>
        </div>
        {hasAnswers && preset === 'answers' && (
          <p className="text-xs text-slate-400">
            Weights set from your quiz answers, including the &ldquo;Your DRep&rdquo; questions. Fine-tune to change them.
          </p>
        )}
        {!hasAnswers && (
          <p className="text-xs text-slate-400">
            Ranked on how reliably DReps show up and explain their votes. Take the quiz to also match on your values.
          </p>
        )}

        {showTuning && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 pt-2 sm:grid-cols-2 [&>*]:min-w-0">
            {SLIDERS.map((s) => {
              const disabled = s.key === 'values' && !hasAnswers;
              const value = weights[s.key];
              return (
                <label key={s.key} className={`block ${disabled ? 'opacity-40' : ''}`}>
                  <span className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-slate-100">{s.label}</span>
                    <span className="text-xs text-slate-400">
                      {s.bipolar ? (value === 0 ? "Don't care" : `${value < 0 ? s.bipolar[0] : s.bipolar[1]} ${Math.abs(value)}`) : value === 0 ? 'Off' : value}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={s.bipolar ? -10 : 0}
                    max={10}
                    step={1}
                    value={value}
                    disabled={disabled}
                    onChange={(e) => setWeight(s.key, Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                  <span className="text-[11px] text-slate-500">
                    {disabled ? 'Take the quiz to use this' : s.help}
                    {s.bipolar && ` · left prefers ${s.bipolar[0].toLowerCase()}`}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <CardFilters
        spec={spec}
        onChange={(next) => {
          setSpec(next);
          setShown(10);
        }}
        cards={Array.from(cardOf.values())}
        defaults={EXPLORE_DEFAULTS}
        optionalStats={EXPLORE_OPTIONAL_STATS}
        resultCount={listed.length}
        extraSorts={[
          { value: 'personal', label: 'Your score', tip: 'Your score from the weights above, with your Power, Charisma and Decentralization bonuses.' },
          { value: 'match', label: 'Values match', disabled: !hasAnswers, tip: TIPS.alignment },
        ]}
      />

      <ol className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 xl:gap-5 [&>*]:min-w-0">
        {listed.slice(0, shown).map((r) => {
          const card =
            cards.get(r.drep.drep_id) ??
            placeholderCard({ drep_id: r.drep.drep_id, name: r.drep.name, image: r.drep.image, ada: r.drep.ada, delegators: r.drep.delegators });
          return (
            <li key={r.drep.drep_id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-slate-900/70 px-3 py-1.5 text-xs">
                <span className="font-mono text-slate-500">#{rankOf.get(r.drep.drep_id)}</span>
                <MyDRepBadge drepId={r.drep.drep_id} />
                {hasAnswers && r.result ? (
                  <>
                    <span className="ml-auto text-slate-300" title={TIPS.alignment}>
                      Alignment <strong className="text-brand-lilac">{Math.round(r.result.matchPercent)}%</strong>
                    </span>
                    <span className="text-slate-300" title={TIPS.personalGovscore}>
                      Aligned{' '}
                      <strong className="text-white">{personalGovScore(r.drep.govscore, r.result.matchPercent).toFixed(1)}</strong>
                    </span>
                  </>
                ) : (
                  <span className="ml-auto text-slate-400">GovScore {r.drep.govscore.toFixed(1)}</span>
                )}
                <span className="text-slate-400" title="Your score from the weights above, including your bonuses.">
                  · You {Math.round(r.score)}
                </span>
                {r.bonus >= 0.005 && (
                  <span className="text-emerald-300" title={bonusTitle(r.bonusParts)}>
                    +{Math.round(r.bonus * 100)}% bonus
                  </span>
                )}
              </div>
              <TradingCard
                variant="scoreboard"
                card={card}
                action={
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDetails(r.drep.drep_id)}
                      aria-haspopup="dialog"
                      className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-slate-800 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
                    >
                      Details
                    </button>
                    <a
                      href={govToolUrl(r.drep.drep_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[44px] w-full items-center justify-center gap-1 rounded-lg bg-violet-600 py-1.5 text-sm font-semibold text-white hover:bg-violet-500"
                    >
                      Delegate <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  </div>
                }
              />
            </li>
          );
        })}
      </ol>
      {listed.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + 20)} className="text-sm text-violet-300 hover:text-violet-200">
          Show {Math.min(20, listed.length - shown)} more of {listed.length}
        </button>
      )}
      {details && rowById.get(details) && (
        <DetailsDialog
          row={rowById.get(details)!}
          rank={rankOf.get(details) ?? 0}
          card={cardOf.get(details)!}
          onClose={() => setDetails(null)}
        />
      )}
    </div>
  );
}

const govToolUrl = (drepId: string) => `https://gov.tools/connected/drep_directory/${drepId}`;

/** A DRep's match details in a window over the list, with their card at its normal size. */
function DetailsDialog({ row, rank, card, onClose }: { row: Row; rank: number; card: CardSummary; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  const name = row.drep.name ?? `${row.drep.drep_id.slice(0, 18)}…`;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:p-8" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${name}: details`}
        className="relative w-full max-w-5xl rounded-2xl border border-slate-700 bg-brand-navy p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
          <X className="h-5 w-5" />
        </button>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[17rem_minmax(0,1fr)] [&>*]:min-w-0">
          <div className="mx-auto w-full max-w-[17rem] space-y-2">
            <TradingCard variant="scoreboard" card={card} />
            <a
              href={govToolUrl(row.drep.drep_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-center gap-1 rounded-lg bg-violet-600 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Delegate on GovTool <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
            <Link href={`/dreps/${row.drep.drep_id}`} className="block text-center text-sm text-violet-300 hover:text-violet-200">
              Full profile →
            </Link>
          </div>
          <div className="space-y-5 md:pt-8">
            {row.result ? (
              <ResultCard result={row.result} rank={rank} bonus={row.bonus} />
            ) : (
              <p className="pr-8 text-sm text-slate-400">
                <span className="font-semibold text-white">#{rank} {name}</span>. Take the quiz to see how closely they match your views.
              </p>
            )}
            <section className="space-y-2">
              <h3 className="font-semibold text-slate-100">Recent votes</h3>
              <RecentVotes drepId={row.drep.drep_id} initial={10} />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
