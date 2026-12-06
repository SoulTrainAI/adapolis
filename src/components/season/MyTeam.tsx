'use client';

/**
 * The game screen's "Your team" panel: the signed-in player's team for the season being
 * played (rank, points, each DRep's points) and a nudge to draft the next season.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { format, formatDistanceToNowStrict } from 'date-fns';
import { Trophy } from 'lucide-react';
import { seasonLabel } from '@/lib/season/points';
import type { LeaderboardTeam, SeasonStatus } from '@/lib/season/leaderboard';

type MyTeamResponse = {
  signed_in: boolean;
  season?: { season_number: number; status: SeasonStatus; starts_at: string; draft_locks_at: string; ends_at: string } | null;
  team?: (Omit<LeaderboardTeam, 'owner' | 'rank'> & { rank: number | null }) | null;
  of?: number;
  next?: { season_number: number; starts_at: string; draft_locks_at: string; drafted: boolean } | null;
  error?: string;
};

export function MyTeam() {
  const [data, setData] = useState<MyTeamResponse | null>(null);
  useEffect(() => {
    const load = () =>
      fetch('/api/fantasy/my-team')
        .then((r) => r.json() as Promise<MyTeamResponse>)
        .then(setData)
        .catch(() => setData(null));
    load();
    window.addEventListener('adapolis:auth', load);
    return () => window.removeEventListener('adapolis:auth', load);
  }, []);

  if (!data || !data.signed_in || data.error) return null;
  const { season, team, next } = data;
  const lateEntry = season && !team && Date.parse(season.draft_locks_at) > Date.now();

  return (
    <section className="rounded-2xl border border-violet-500/40 bg-violet-950/30 p-5" aria-label="Your team">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold text-white">
          <Trophy className="h-5 w-5 text-amber-300" aria-hidden />
          {team ? (team.name || 'Your team') : 'Your team'}
          {season && <span className="text-sm font-normal text-slate-300">· {seasonLabel(season.season_number)}</span>}
        </h2>
        {team && (
          <div className="flex items-center gap-4 text-right">
            <div>
              <p className="text-3xl font-bold text-amber-300">{team.points}</p>
              <p className="text-xs uppercase tracking-wider text-slate-300">points</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-white">{team.rank !== null ? `#${team.rank}` : '–'}</p>
              <p className="text-xs uppercase tracking-wider text-slate-300">{team.rank !== null ? `of ${data.of} teams` : 'not in the global game'}</p>
            </div>
          </div>
        )}
      </div>

      {team ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {team.picks.map((p) => (
            <li key={p.drep_id} className="rounded-xl border border-slate-700 bg-slate-900/70 p-3">
              <Link href={`/dreps/${p.drep_id}`} className="block truncate font-semibold text-white hover:text-violet-200">
                {p.name ?? `${p.drep_id.slice(0, 12)}…`}
              </Link>
              <p className="mt-1 text-2xl font-bold text-violet-200">{p.contribution}</p>
              <p className="text-xs text-slate-300">season points{p.swapped_from ? ` (incl. ${p.swapped_from.name ?? 'retired DRep'})` : ''}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-300">
          {lateEntry
            ? `You haven't drafted for the ${seasonLabel(season!.season_number)} yet. Late entry closes in ${formatDistanceToNowStrict(new Date(season!.draft_locks_at))}.`
            : `You don't have a team in the ${season ? seasonLabel(season.season_number) : 'current season'}.`}{' '}
          {lateEntry && (
            <Link href="/draft" className="font-semibold text-violet-300 underline">
              Draft now
            </Link>
          )}
        </p>
      )}

      {next && (
        <p className="mt-4 border-t border-slate-700 pt-3 text-sm text-slate-300">
          {next.drafted ? (
            <>
              ✓ Your {seasonLabel(next.season_number)} team is drafted. You can change it until {format(new Date(next.draft_locks_at), 'd MMM, p')}.{' '}
              <Link href="/draft" className="font-semibold text-violet-300 underline">Edit it</Link>
            </>
          ) : (
            <>
              {seasonLabel(next.season_number)} starts {format(new Date(next.starts_at), 'd MMM')}.{' '}
              <Link href="/draft" className="font-semibold text-violet-300 underline">Draft your {seasonLabel(next.season_number)} team</Link>
            </>
          )}
        </p>
      )}
    </section>
  );
}
