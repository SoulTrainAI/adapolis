import { draftSeason } from './fantasy';
import { seasonLabel } from './points';
import type { RecapInput } from './recap';

/** The season open for drafting, if it follows the race being recapped. */
export async function nextSeasonFor(race: { ends_at: number }): Promise<RecapInput['next']> {
  const next = await draftSeason();
  if (!next) return null;
  const starts = Math.floor(new Date(next.starts_at).getTime() / 1000);
  if (starts < race.ends_at - 86_400) return null;
  return {
    label: seasonLabel(next.season_number),
    starts_at: starts,
    locks_at: Math.floor(new Date(next.draft_locks_at).getTime() / 1000),
    ends_at: Math.floor(new Date(next.ends_at).getTime() / 1000),
  };
}
