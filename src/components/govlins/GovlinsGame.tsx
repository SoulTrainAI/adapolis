'use client';

import { useEffect, useRef, useState } from 'react';
import { Backpack, Map as MapIcon, Skull, Users } from 'lucide-react';
import { raid } from '@/lib/govlins/boss';
import { BossTab } from './BossTab';
import { ItemsTab } from './ItemsTab';
import { PartyTab } from './PartyTab';
import { QuestTab } from './QuestTab';
import { useGovlins } from './useGovlins';

const TABS = [
  { id: 'party', label: 'Party', Icon: Users },
  { id: 'bosses', label: 'Bosses', Icon: Skull },
  { id: 'quests', label: 'Quests', Icon: MapIcon },
  { id: 'items', label: 'Items', Icon: Backpack },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function GovlinsGame() {
  const game = useGovlins();
  const [tab, setTab] = useState<Tab | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const locked = game.run !== null && game.run.scene.at !== 'over';

  useEffect(() => {
    if (game.ready && tab === null) setTab(game.run ? 'quests' : 'party');
  }, [game.ready, game.run, tab]);

  const go = (t: Tab) => {
    setTab(t);
    top.current?.scrollIntoView({ block: 'start' });
  };
  const chests = game.party.length ? (game.bosses?.bosses ?? []).filter((b) => !game.save.looted.includes(b.proposal_id) && raid(b, game.party).state === 'slain').length : 0;
  const paths = game.party.filter((h) => h.canChoosePath).length;
  const note: Partial<Record<Tab, string>> = {
    party: paths ? String(paths) : undefined,
    bosses: chests ? String(chests) : undefined,
    quests: locked ? '!' : undefined,
  };

  return (
    <div ref={top} className="scroll-mt-20 space-y-6">
      <div role="tablist" aria-label="Govlins" className="grid grid-cols-4 gap-1 rounded-xl border border-slate-700 bg-slate-900 p-1">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`govlins-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="govlins-panel"
            onClick={() => setTab(id)}
            className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-lg text-sm font-semibold sm:flex-row sm:gap-2 sm:text-base ${tab === id ? 'bg-slate-700 text-white' : 'text-slate-300 hover:text-white'}`}
          >
            <Icon className="h-5 w-5" aria-hidden /> {label}
            {note[id] && <span className="absolute right-1.5 top-1.5 min-w-[1.25rem] rounded-full bg-amber-400 px-1 text-center text-xs font-bold leading-5 text-amber-950 sm:static">{note[id]}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="govlins-panel" aria-labelledby={tab ? `govlins-tab-${tab}` : undefined}>
        {tab === null ? (
          <p className="text-slate-400">Opening the keep…</p>
        ) : tab === 'party' ? (
          <PartyTab game={game} locked={locked} goQuest={() => go('quests')} />
        ) : tab === 'bosses' ? (
          <BossTab game={game} goParty={() => go('party')} />
        ) : tab === 'quests' ? (
          <QuestTab game={game} goParty={() => go('party')} />
        ) : (
          <ItemsTab game={game} locked={locked} />
        )}
      </div>
    </div>
  );
}
