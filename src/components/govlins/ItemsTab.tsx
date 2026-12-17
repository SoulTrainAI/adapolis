'use client';

import { BEASTS } from '@/lib/govlins/beasts';
import { ITEMS, MAX_RANK } from '@/lib/govlins/items';
import { equip } from '@/lib/govlins/save';
import { ItemLine, ItemTile } from './parts';
import type { Govlins } from './useGovlins';

export function ItemsTab({ game, locked }: { game: Govlins; locked: boolean }) {
  const { save, update, party } = game;
  const owned = ITEMS.filter((i) => save.items[i.id]).sort((a, b) => (a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0));
  const missing = ITEMS.filter((i) => !save.items[i.id]);
  const relics = missing.filter((i) => i.beast);
  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-display text-2xl font-bold">Your items</h2>
        <p className="text-slate-300">
          {owned.length} of {ITEMS.length} found. Find one again and it gets stronger, up to +{MAX_RANK - 1}.
        </p>
        {owned.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-6 text-center text-slate-300">Nothing yet. Quests drop gear, and bosses drop relics.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {owned.map((i) => {
              const own = save.items[i.id];
              const away = own.holder && !party.some((h) => h.id === own.holder) ? game.heroFor(own.holder)?.name ?? 'a hero who left' : null;
              return (
                <li key={i.id} className="min-w-0 rounded-xl border border-slate-700 bg-slate-900/70 p-4">
                  <ItemLine item={i} rank={own.rank}>
                    <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                      Held by
                      <select
                        value={own.holder ?? ''}
                        disabled={locked}
                        onChange={(e) => update((s) => equip(s, i.id, e.target.value || null))}
                        className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-2 text-base text-white disabled:opacity-50"
                      >
                        <option value="">Nobody</option>
                        {party.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                        {away && <option value={own.holder!}>{away} (not in the party)</option>}
                      </select>
                    </label>
                  </ItemLine>
                </li>
              );
            })}
          </ul>
        )}
        {locked && owned.length > 0 && <p className="mt-3 text-sm text-amber-200">Gear is locked until your quest is over.</p>}
      </section>

      {relics.length > 0 && (
        <section>
          <h2 className="font-display text-2xl font-bold">Relics still out there</h2>
          <p className="text-slate-300">Only real governance actions drop these, one kind each.</p>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {relics.map((i) => (
              <li key={i.id} className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                <span className="opacity-50">
                  <ItemTile item={i} />
                </span>
                <span>
                  <span className="block font-semibold text-slate-200">{i.name}</span>
                  <span className="block text-sm text-slate-400">
                    {BEASTS[i.beast!].name} · {BEASTS[i.beast!].action}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
