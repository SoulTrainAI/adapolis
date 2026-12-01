'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Landmark } from 'lucide-react';
import { AFFILIATIONS, PARTIES, partyInfo, type Affiliation } from '@/lib/parties/platforms';
import type { DrepParty as DrepPartyData } from '@/lib/parties/data';
import { PARTY_STYLE } from './style';

export function PartyBadge({ party, size = 'md' }: { party: Affiliation; size?: 'sm' | 'md' }) {
  const info = partyInfo(party);
  if (!info) return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border font-semibold ${PARTY_STYLE[party].badge} ${size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'}`}>
      <Landmark className={size === 'sm' ? 'h-3 w-3' : 'h-4 w-4'} aria-hidden /> {info.name}
    </span>
  );
}

export function DrepParty({ drepId }: { drepId: string }) {
  const [data, setData] = useState<{ party: DrepPartyData | null; is_this_drep: boolean } | null>(null);
  const [choice, setChoice] = useState<string>('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    fetch(`/api/dreps/${drepId}/party`)
      .then((r) => r.json() as Promise<{ party: DrepPartyData | null; is_this_drep: boolean }>)
      .then((d) => { setData(d); setChoice(d.party?.declared ?? ''); })
      .catch(() => setData({ party: null, is_this_drep: false }));
  }, [drepId]);
  useEffect(load, [load]);

  async function save() {
    setMsg(null);
    const res = await fetch(`/api/dreps/${drepId}/party`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ party: choice || null }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return setMsg({ ok: false, text: body.error ?? `HTTP ${res.status}` });
    setMsg({ ok: true, text: choice ? 'Saved. Your declared party now shows here and on your cards.' : 'Cleared. Your vote-based placement shows again.' });
    load();
  }

  if (!data) return null;
  const p = data.party;
  const rows = PARTIES.map((party) => {
    const s = p?.scores?.[party.id];
    return { party, agree: s?.agree ?? 0, total: s?.total ?? 0 };
  }).filter((r) => r.total > 0).sort((a, b) => b.agree / b.total - a.agree / a.total);

  return (
    <section className="mt-10 space-y-4 rounded-2xl border border-slate-800 bg-slate-950/40 p-4 sm:p-6" aria-labelledby="drep-party">
      <header className="flex flex-wrap items-center gap-2">
        <h2 id="drep-party" className="flex items-center gap-2 text-2xl font-bold text-white">
          <Landmark className="h-6 w-6 text-brand-gold" aria-hidden /> Party
        </h2>
        <Link href="/parties" className="text-sm text-violet-300 hover:text-violet-200">How parties work →</Link>
      </header>

      {!p?.party ? (
        <p className="text-slate-400">Not placed yet. Placement needs votes on treasury requests, hard forks or pool settings, and runs a few times a day.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <PartyBadge party={p.party} />
            <span className="text-sm text-slate-400">{p.declared ? 'Declared by the DRep' : 'Placed by their votes'}</span>
          </div>
          {p.declared && p.inferred && (
            <p className="text-sm text-slate-300">
              Their votes are closest to <span className={PARTY_STYLE[p.inferred].text}>{partyInfo(p.inferred)?.name}</span>
              {p.inferred === p.declared ? ', matching what they declared.' : '.'}
            </p>
          )}
          {!p.declared && p.inferred === 'independent' && p.scorable > 0 && (
            <p className="text-sm text-slate-400">No platform fits clearly enough yet ({p.scorable} scorable votes).</p>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-slate-500">How often their votes match each platform</p>
          <ul className="space-y-1.5">
            {rows.map((r) => (
              <li key={r.party.id} className="grid grid-cols-[7.5rem_1fr_6.5rem] items-center gap-2 text-sm">
                <span className={PARTY_STYLE[r.party.id].text}>{r.party.short}</span>
                <span className="h-2 overflow-hidden rounded-full bg-slate-800" aria-hidden>
                  <span className={`block h-full ${PARTY_STYLE[r.party.id].bar}`} style={{ width: `${(r.agree / r.total) * 100}%` }} />
                </span>
                <span className="text-right text-slate-300">{r.agree} of {r.total} · {Math.round((r.agree / r.total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.is_this_drep && (
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <label htmlFor="declare-party" className="block text-sm font-semibold text-white">Declare your party</label>
          <p className="text-xs text-slate-400">Your declaration shows on your profile and cards. Your vote-based placement stays visible next to it.</p>
          <div className="flex flex-wrap gap-2">
            <select id="declare-party" value={choice} onChange={(e) => setChoice(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white">
              <option value="">Use my votes (no declaration)</option>
              {AFFILIATIONS.map((a) => <option key={a} value={a}>{partyInfo(a)?.name}</option>)}
            </select>
            <button type="button" onClick={save} className="min-h-[44px] rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500">Save</button>
          </div>
          {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`} role="status">{msg.text}</p>}
        </div>
      )}
    </section>
  );
}
