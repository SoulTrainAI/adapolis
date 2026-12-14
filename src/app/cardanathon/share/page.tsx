import type { Metadata } from 'next';
import Link from 'next/link';
import { getRace } from '@/lib/season/race';
import { buildDailyRecap, lastFullDay } from '@/lib/season/recap';
import { nextSeasonFor } from '@/lib/season/recap-data';
import { RecapShare } from '@/components/season/RecapShare';

export const dynamic = 'force-dynamic';

// A posting kit, not a page to find: kept out of search results.
export const metadata: Metadata = { title: 'Cardanathon daily recap — ADApolis', robots: { index: false, follow: false } };

/**
 * /cardanathon/share?day=<n>|today — the daily recap graphic and X thread with
 * share buttons, in any browser and with no wallet. Exists because wallet apps'
 * built-in browsers (where the admin signs in on a phone) can't share or save
 * images. The recap is written to be posted publicly, so nothing here is private.
 */
export default async function RecapSharePage({ searchParams }: { searchParams: { day?: string } }) {
  const race = await getRace();
  const full = lastFullDay(race, race.now);
  const days = Math.round((race.ends_at - race.starts_at) / 86_400);
  const param = searchParams.day;
  const today = param === 'today';
  // Same rules as the graphic: a numbered day can't be later than the last full day.
  const day = today ? Math.min(full + 1, days) : param && /^\d+$/.test(param) ? Math.max(1, Math.min(Number(param), Math.max(full, 1))) : full;
  const recap = day >= 1 ? buildDailyRecap({ ...race, next: await nextSeasonFor(race).catch(() => null) }, day, race.now) : null;
  const tab = (label: string, href: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold ${active ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200'}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="min-h-screen bg-brand-navy px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="font-display text-2xl font-bold">Cardanathon daily recap</h1>
        <div className="flex flex-wrap gap-2">
          {tab('Last full day', '/cardanathon/share', !today && day === full)}
          {tab('Today so far', '/cardanathon/share?day=today', today)}
        </div>
        {!recap ? (
          <p className="text-slate-400">No recap yet: the race needs a full day with points.</p>
        ) : (
          <>
            <p className="text-sm text-slate-400">
              Day {recap.day} of {recap.days}
              {recap.final ? ' · full time' : ''}
              {today ? ' · so far today' : ''}
            </p>
            <RecapShare recap={recap} dayParam={today ? 'today' : recap.day} />
          </>
        )}
      </div>
    </div>
  );
}
