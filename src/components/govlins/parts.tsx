'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Star, X } from 'lucide-react';
import type { CardSummary } from '@/lib/cards/types';
import { classOf } from '@/lib/govlins/classes';
import type { Hero } from '@/lib/govlins/hero';
import { itemMods, type Item } from '@/lib/govlins/items';
import { describeMods } from '@/lib/govlins/mods';
import { CLASS_ICONS, ITEM_ICONS, RARITY } from './icons';

export const btn = {
  gold: 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-amber-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40',
  line: 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-600 px-4 py-2 font-semibold text-slate-100 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-40',
  quiet: 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 font-semibold text-slate-300 transition hover:text-white',
};

/** The card's own art: the DRep's approved picture, or their generated Tessera art. */
export function Portrait({ card, className }: { card: CardSummary; className?: string }) {
  const [failed, setFailed] = useState(false);
  const Icon = CLASS_ICONS[classOf(card.drep_class?.id).id];
  if (failed)
    return (
      <span className={`flex items-center justify-center bg-gradient-to-br from-violet-800 to-slate-900 text-violet-200 ${className ?? ''}`}>
        <Icon className="h-1/2 w-1/2" aria-hidden />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own art route, or an approved DRep picture on any host
    <img
      src={card.card_art ?? `/api/cards/${card.drep_id}/art?px=300&w=${card.season.window}`}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      className={`object-cover ${className ?? ''}`}
      onError={() => setFailed(true)}
    />
  );
}

/** Frames change as a hero grows: plain, then violet with a path, then gold once ascended. */
export function frameFor(h: Hero): string {
  return h.ascended ? 'border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.35)]' : h.path ? 'border-violet-500' : 'border-slate-600';
}

export function Bar({ value, max, color, label, className }: { value: number; max: number; color: string; label: string; className?: string }) {
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-slate-800 ${className ?? ''}`} role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${color}`} style={{ width: `${max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%` }} />
    </div>
  );
}

export const hpColor = (hp: number, max: number) => (hp * 3 <= max ? 'bg-red-500' : hp * 3 <= max * 2 ? 'bg-amber-400' : 'bg-emerald-400');

export function Stars({ n, of, className }: { n: number; of?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className ?? ''}`} aria-label={of ? `${n} of ${of} stars` : `${n} ${n === 1 ? 'star' : 'stars'}`}>
      {Array.from({ length: of ?? n }, (_, i) => (
        <Star key={i} className={`h-[1em] w-[1em] ${i < n ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`} aria-hidden />
      ))}
    </span>
  );
}

export function ItemTile({ item, rank = 1, size = 'md' }: { item: Item; rank?: number; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = ITEM_ICONS[item.id] ?? Star;
  const box = size === 'sm' ? 'h-8 w-8' : size === 'md' ? 'h-12 w-12' : 'h-20 w-20';
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center rounded-lg border-2 ${RARITY[item.rarity].ring} ${RARITY[item.rarity].tile} ${box}`}>
      <Icon className="h-1/2 w-1/2" aria-hidden />
      {rank > 1 && <span className="absolute -bottom-1.5 -right-1.5 rounded-full bg-amber-400 px-1.5 text-xs font-bold leading-5 text-amber-950">+{rank - 1}</span>}
    </span>
  );
}

export function ItemLine({ item, rank = 1, children }: { item: Item; rank?: number; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <ItemTile item={item} rank={rank} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-white">
          {item.name} <span className={`text-xs font-medium ${RARITY[item.rarity].text}`}>{RARITY[item.rarity].label}</span>
        </p>
        <p className="text-sm text-slate-200">{describeMods(itemMods(item, rank))}</p>
        <p className="text-sm italic text-slate-400">{item.flavor}</p>
        {children}
      </div>
    </div>
  );
}

/** A panel over the page: slides up on phones, centred on bigger screens. Esc or a tap outside closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const stops = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select');
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    panel.current?.focus();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);
  return createPortal(
    <div className="theme-dark fixed inset-0 z-[100] flex items-end justify-center bg-black/70 text-slate-100 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-700 bg-slate-900 p-5 outline-none sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-2xl font-bold text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
