import type { Affiliation } from '@/lib/parties/platforms';

/** Fixed class names per party so Tailwind can see them. */
export const PARTY_STYLE: Record<Affiliation, { badge: string; bar: string; text: string }> = {
  roadmap: { badge: 'border-sky-500/60 bg-sky-950/50 text-sky-200', bar: 'bg-sky-500', text: 'text-sky-300' },
  guardians: { badge: 'border-amber-500/60 bg-amber-950/50 text-amber-200', bar: 'bg-amber-500', text: 'text-amber-300' },
  growth: { badge: 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200', bar: 'bg-emerald-500', text: 'text-emerald-300' },
  decentralists: { badge: 'border-violet-500/60 bg-violet-950/50 text-violet-200', bar: 'bg-violet-500', text: 'text-violet-300' },
  commons: { badge: 'border-rose-500/60 bg-rose-950/50 text-rose-200', bar: 'bg-rose-500', text: 'text-rose-300' },
  independent: { badge: 'border-slate-500/60 bg-slate-900/70 text-slate-200', bar: 'bg-slate-400', text: 'text-slate-300' },
};
