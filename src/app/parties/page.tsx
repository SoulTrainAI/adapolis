/**
 * Parties: the five governance platforms, who is in each, and exactly how
 * DReps are placed, with every proposal's tags in public.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { Landmark } from 'lucide-react';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { getCards } from '@/lib/cards/data';
import { getPartyRoster } from '@/lib/parties/data';
import { LARGE_ADA, PARTIES, INDEPENDENT, type Affiliation } from '@/lib/parties/platforms';
import { MIN_AGREEMENT, MIN_MARGIN, MIN_PARTY_VOTES, MIN_SCORABLE } from '@/lib/parties/infer';
import { PARTY_STYLE } from '@/components/parties/style';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Parties — ADApolis',
  description: 'Five Cardano governance platforms: The Architects, Treasury Hawks, Rocketeers, The Swarm and Gardeners. See which DReps vote with each, and exactly how they are placed.',
};

const PURPOSE_LABEL: Record<string, string> = {
  core_research: 'Core development and research',
  integrations_defi: 'DeFi and integrations',
  marketing_events: 'Marketing and events',
  public_goods: 'Public goods',
  governance_ops: 'Governance operations',
  other: 'Other',
};

type Tag = { proposal_id: string; founding_entity: boolean; purpose: string; withdrawal_ada: number | null; accountability: string; reason: string | null; source: string };

const ada = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M` : `${Math.round(n / 1000)}K`);

export default async function PartiesPage() {
  const [roster, cards, tagsRes, titlesRes] = await Promise.all([
    getPartyRoster().catch(() => new Map<string, { party: Affiliation; declared: boolean }>()),
    getCards().catch(() => null),
    supabaseAdmin.from('proposal_tags').select('proposal_id, founding_entity, purpose, withdrawal_ada, accountability, reason, source'),
    supabaseAdmin.from('proposals').select('proposal_id, title, proposed_epoch').eq('action_type', 'TreasuryWithdrawals'),
  ]);
  const byId = new Map((cards?.cards ?? []).map((c) => [c.drep_id, c]));
  const members = new Map<Affiliation, Array<{ id: string; name: string; ada: number; declared: boolean }>>();
  for (const [id, r] of Array.from(roster)) {
    const c = byId.get(id);
    if (!c) continue;
    const list = members.get(r.party) ?? [];
    list.push({ id, name: c.name ?? `${id.slice(0, 14)}…`, ada: c.ada, declared: r.declared });
    members.set(r.party, list);
  }
  members.forEach((list) => list.sort((a, b) => b.ada - a.ada));
  const power = (p: Affiliation) => (members.get(p) ?? []).reduce((s, m) => s + m.ada, 0);
  const titles = new Map((titlesRes.data ?? []).map((t) => [t.proposal_id as string, t as { title: string | null; proposed_epoch: number | null }]));
  const tags = ((tagsRes.data ?? []) as Tag[]).sort((a, b) => (titles.get(b.proposal_id)?.proposed_epoch ?? 0) - (titles.get(a.proposal_id)?.proposed_epoch ?? 0));

  const group = (id: Affiliation, name: string, tagline: string, yes: string[], no: string[]) => {
    const list = members.get(id) ?? [];
    return (
      <section key={id} className={`space-y-3 rounded-2xl border p-4 sm:p-5 ${PARTY_STYLE[id].badge}`}>
        <header className="space-y-1">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-white"><Landmark className="h-5 w-5" aria-hidden /> {name}</h2>
          <p className="text-slate-200">{tagline}</p>
          <p className="text-sm text-slate-300">{list.length} DReps · {ada(power(id))} ADA of voting power</p>
        </header>
        {(yes.length > 0 || no.length > 0) && (
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            {yes.length > 0 && <div><p className="font-semibold text-white">Votes yes on</p><ul className="list-disc pl-5 text-slate-200">{yes.map((y) => <li key={y}>{y}</li>)}</ul></div>}
            {no.length > 0 && <div><p className="font-semibold text-white">Votes no on</p><ul className="list-disc pl-5 text-slate-200">{no.map((y) => <li key={y}>{y}</li>)}</ul></div>}
          </div>
        )}
        {list.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-slate-200">Members, largest first</summary>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((m) => (
                <li key={m.id} className="truncate">
                  <Link href={`/dreps/${m.id}`} className="text-white hover:underline">{m.name}</Link>
                  <span className="text-slate-400"> · {ada(m.ada)}{m.declared ? ' · declared' : ''}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-brand-navy px-4 py-10 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-3">
          <p className="text-sm uppercase tracking-wider text-violet-300">Governance</p>
          <h1 className="text-4xl font-bold">Parties</h1>
          <p className="max-w-3xl text-slate-300">
            Cardano has no official parties, so ADApolis describes five platforms that match how DReps actually vote. Every DRep is placed in the one their
            votes agree with most, or stays a Wildcard when none fits clearly. DReps can declare a different party by signing with their DRep key. Parties are
            for information, card traits and matching only: they never affect points, Draft Cost or prizes.
          </p>
        </header>

        <div className="space-y-4">
          {PARTIES.map((p) => group(p.id, p.name, p.tagline, p.yes, p.no))}
          {group('independent', INDEPENDENT.name, `${INDEPENDENT.tagline} Also where every DRep starts until they have enough votes.`, [], [])}
        </div>

        <section className="space-y-3" id="method">
          <h2 className="text-2xl font-bold">How DReps are placed</h2>
          <ol className="list-decimal space-y-2 pl-5 text-slate-300">
            <li>
              <span className="text-white">Each treasury request is tagged</span>: whether a founding entity (IO, EMURGO, the Cardano Foundation, Intersect or the
              Midnight Foundation) proposed or runs it, what it pays for, and whether it commits to milestones, escrow, independent oversight or open bidding
              (&quot;strong&quot; accountability). An AI reads only the proposal&apos;s own text; the size comes from the chain, and requests of {ada(LARGE_ADA)} ADA
              or more count as large. An admin can correct any tag. Every tag is listed below.
            </li>
            <li><span className="text-white">Each platform predicts a vote</span> on each tagged request, and on hard forks and stake-pool settings: yes, no, or no stance.</li>
            <li><span className="text-white">Each DRep&apos;s Yes and No votes are compared</span> with every platform. Abstains don&apos;t count.</li>
            <li>
              <span className="text-white">A DRep joins the best-fitting party</span> only with at least {MIN_SCORABLE} comparable votes, at least {MIN_PARTY_VOTES} on
              that platform, at least {Math.round(MIN_AGREEMENT * 100)}% agreement, and a clear lead: parties are ranked by the Wilson lower bound of their agreement
              rate (the same confidence measure as GovScore) and the winner must lead the next by {Math.round(MIN_MARGIN * 100)} points. Otherwise they&apos;re
              Wildcards.
            </li>
            <li><span className="text-white">A declared party always shows</span>, with the vote-based placement next to it, so anyone can compare what a DRep says with how they vote.</li>
          </ol>
          <p className="text-sm text-slate-400">
            The platforms describe positions, not organisations. If a real Cardano party forms, membership in it is shown separately. The code is public in the
            ADApolis repository (src/lib/parties).
          </p>
        </section>

        <section className="space-y-3" id="tags">
          <h2 className="text-2xl font-bold">Proposal tags</h2>
          {tags.length === 0 ? (
            <p className="text-slate-400">Tagging runs with each data refresh. Tags will appear here shortly.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead className="bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
                  <tr><th className="p-2">Proposal</th><th className="p-2">ADA</th><th className="p-2">Founding entity</th><th className="p-2">Pays for</th><th className="p-2">Accountability</th></tr>
                </thead>
                <tbody>
                  {tags.map((t) => (
                    <tr key={t.proposal_id} className="border-t border-slate-800 align-top">
                      <td className="p-2">
                        <span className="text-white">{titles.get(t.proposal_id)?.title ?? `${t.proposal_id.slice(0, 18)}…`}</span>
                        {t.reason && <p className="text-xs text-slate-400">{t.reason}{t.source === 'admin' ? ' (corrected by admin)' : ''}</p>}
                      </td>
                      <td className="p-2 text-slate-300">{t.withdrawal_ada !== null ? ada(Number(t.withdrawal_ada)) : '—'}</td>
                      <td className="p-2 text-slate-300">{t.founding_entity ? 'Yes' : 'No'}</td>
                      <td className="p-2 text-slate-300">{PURPOSE_LABEL[t.purpose] ?? t.purpose}</td>
                      <td className="p-2 text-slate-300">{t.accountability === 'strong' ? 'Strong' : 'Weak'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
