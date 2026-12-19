import type { Metadata } from 'next';
import Link from 'next/link';
import { SeasonTabs } from '@/components/season/SeasonTabs';
import { GovlinsGame } from '@/components/govlins/GovlinsGame';
import { Mascot } from '@/components/govlins/Art';
import { BEASTS } from '@/lib/govlins/beasts';
import { ASCEND_HITS, ASCEND_LEVEL, CLASS_LIST, PATH_LEVEL } from '@/lib/govlins/classes';
import { DREP_CLASSES } from '@/lib/cards/classes';
import { PARTY_BUDGET, PARTY_SIZE } from '@/lib/govlins/party';
import { POINT_RULES } from '@/lib/season/points';

export const metadata: Metadata = {
  title: 'Govlins — ADApolis',
  description: 'A fantasy adventure run on real Cardano governance. Build a party of DReps, quest for gear, and watch their real votes bring down the bosses.',
};

const Q = POINT_RULES.rationaleQuality;

export default function GovlinsPage() {
  return (
    <div className="min-h-screen bg-brand-navy px-4 py-12 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1440px] space-y-8">
        <SeasonTabs active="govlins" />

        <div className="theme-dark space-y-8 rounded-3xl bg-[#0B1020] text-slate-100 sm:p-6">
          <header className="relative flex items-center gap-4 overflow-hidden rounded-3xl border border-violet-500/30 bg-[#1B1440] p-5 sm:gap-8 sm:p-8">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-5xl font-black text-white sm:text-7xl">Govlins</h1>
              <p className="mt-2 font-display text-xl font-bold text-amber-300 sm:text-2xl">They feed on missed votes.</p>
              <p className="mt-3 max-w-xl text-slate-200">
                Build a party of real DReps. Their record makes them strong, their votes bring down the bosses, and the rest is up to you.
              </p>
            </div>
            <Mascot className="w-32 shrink-0 self-end sm:w-56" />
          </header>

          <GovlinsGame />

          <details className="rounded-xl border border-slate-700 bg-slate-900/60 p-5 text-slate-300">
            <summary className="cursor-pointer font-semibold text-white">How to play, and where the numbers come from</summary>
            <div className="mt-4 grid gap-6 text-sm leading-relaxed md:grid-cols-2">
              <section className="space-y-2">
                <h2 className="font-semibold text-white">Your heroes</h2>
                <p>
                  Every hero is a DRep’s card. Up to {PARTY_SIZE} heroes, {PARTY_BUDGET} stars, the same prices as the Cardanathon draft. You don’t need to own anything or connect a wallet.
                </p>
                <p>
                  If your wallet holds a DRep’s ADApolis card, that DRep joins your party free and doesn’t use any stars. Hold five and you can field five of the biggest names. One copy is enough; more copies or rarer editions add nothing. Sign in with your wallet to have your cards checked.
                </p>
                <p>
                  A card you hold plays as that copy and keeps its own story: its level, path and the bosses it has beaten. The story stays with the card if you trade it, and anyone can look it up. Free progress you earned while signed in can move into a blank copy once. To keep stories honest, quests played while signed in are checked: the site rolls the dice and replays your moves before the XP counts.
                </p>
                <p>
                  Strike comes from the ADA delegated to them, skills from how many people delegate, guard from how often they vote, and HP from how many votes they’ve cast. Stronger strikes cost more stars, so small DReps hold their own.
                </p>
                <p>
                  Heroes earn XP on quests and from bosses. At level {PATH_LEVEL} they choose a path. At level {ASCEND_LEVEL}, with {ASCEND_HITS} real votes on bosses you’ve beaten, they ascend.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-semibold text-white">Bosses</h2>
                <p>
                  A hero hits a boss by really voting on it: {POINT_RULES.vote} damage, +{POINT_RULES.early} for voting in the first half, up to +{Q.detailed} for explaining why, plus their level and one roll of their power die. Each roll is fixed, so refreshing never changes it.
                </p>
                <p>Yes, No and Abstain hit exactly as hard. The deadline is the enemy, never the proposal.</p>
                <p>{Object.values(BEASTS).map((b) => `${b.name}: ${b.action.toLowerCase()}`).join('. ')}.</p>
              </section>
              <section className="space-y-2">
                <h2 className="font-semibold text-white">Fighting on quests</h2>
                <p>
                  The party shares a handful of stars each round. Each hero can act once: strike, or use their class skill. Heroes who rest raise their guard. Every govlin shows what it’s about to do, so plan around it. From round 7 the deadline closes in and bites get worse.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-semibold text-white">Classes</h2>
                <ul className="space-y-1">
                  {CLASS_LIST.map((c) => {
                    const from = DREP_CLASSES.find((d) => d.id === c.from);
                    return (
                      <li key={c.id}>
                        <span className="font-semibold text-slate-100">{c.name}</span>
                        {from ? ` (${from.label}).` : '.'} {c.blurb}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
            <p className="mt-5 border-t border-slate-700 pt-4 text-sm">
              Govlins is just for fun. It earns no points or prizes, nothing in it can be sold, and it never changes a DRep’s scores or the{' '}
              <Link href="/cardanathon" className="text-violet-300 hover:text-violet-200">
                Cardanathon
              </Link>
              . Your progress is kept in this browser, and with your wallet once you sign in. The rules, including what cards do here, may change.
            </p>
          </details>
        </div>
      </div>
    </div>
  );
}
