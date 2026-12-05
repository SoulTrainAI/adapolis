import type { Metadata } from 'next';
import { Gem } from 'lucide-react';
import { MintView } from '@/components/mint/MintView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mint NFTs — ADApolis',
  description: 'Claim the DRep cards you won in the Cardanathon, and try minting on the Preprod testnet.',
};

const RULES: Array<[string, string]> = [
  ['Who wins', 'At each season’s end, every DRep who was registered all season and voted at least once gets one card: a DRep All-Star for the top 10, a Season Card for everyone else. DReps can mint up to 5 of their Season Card or up to 10 of their All-Star. The top 10% of prize-eligible teams (at least 25) mint 1 card of each of their 5 picks, and the top 10 teams mint 2 of each.'],
  ['Seasonal Sets', 'Each season is one set and one collection: the 10 DRep All-Stars (Gold, Silver, Bronze and 7 Holographic) and a Season Card for every other eligible DRep. Every NFT carries a Card Type trait (DRep All-Star or Season Card), so marketplaces can filter the set. Season 1 is the Genesis set. The ADApolis wallet can mint up to 3 of every card, so a complete set is always on the market.'],
  ['When', 'The mint window opens 48 hours after the season ends (so the ADApolis team can test-mint and check every card) and closes 3 epochs (about 15 days) after the season ends. Unclaimed copies are never minted, so supply is fixed forever.'],
  ['Cost', 'You pay only the Cardano network fee and the minimum ADA that travels with the NFT (about 1.5–2 ADA, most of which stays with it). ADApolis charges nothing.'],
  ['Team Test Mint', 'The first pressing of each card is minted by the ADApolis team to ensure quality. Test Pressing cards may be used or distributed for promotion or other business needs at the team’s discretion.'],
  ['Royalty', 'Resales carry a 5% creator royalty (CIP-27) to the ADApolis wallet, the same public wallet that takes donations and holds the house copies. Marketplaces honour it voluntarily.'],
  ['Testnet first', 'Every mint runs on the Preprod testnet until mainnet minting is switched on. Each collection has its own policy, time-locked to close when its mint window ends, so nobody (ADApolis included) can mint more afterwards. You sign one transaction in your own wallet; ADApolis co-signs and never holds your keys or your ADA.'],
];

export default function MintPage() {
  return (
    <div className="min-h-screen bg-brand-navy px-4 py-10 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1200px] space-y-8">
        <header className="space-y-2">
          <h1 className="flex items-center gap-3 text-4xl font-bold">
            <Gem className="h-9 w-9 text-brand-gold" aria-hidden /> Mint NFTs
          </h1>
          <p className="max-w-3xl text-slate-300">
            Won a DRep card? Claim it here while the mint window is open. Minting runs on the Preprod testnet for now, so you can try the whole flow with free test ADA; mainnet comes later.
          </p>
        </header>
        <MintView />
        <section className="space-y-3">
          <h2 className="text-xl font-bold">How minting works</h2>
          <dl className="grid gap-3 md:grid-cols-2">
            {RULES.map(([t, d]) => (
              <div key={t} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <dt className="font-semibold text-white">{t}</dt>
                <dd className="mt-1 text-sm text-slate-300">{d}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-slate-500">
            DRep All-Star NFTs are digital collectibles only: no yield, no revenue share, no votes, and no promise of value.
          </p>
        </section>
      </div>
    </div>
  );
}
