import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { getLeaderboard } from '@/lib/season/leaderboard';
import { openDraftSeasons } from '@/lib/season/fantasy';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';

export const dynamic = 'force-dynamic';

/**
 * GET → the signed-in player's team for the season being played (rank, points, each DRep's
 * points), plus whether they've drafted the next season. For the game screen.
 */
export async function GET() {
  const me = currentStakeAddress();
  if (!me) return NextResponse.json({ signed_in: false });
  try {
    const board = await getLeaderboard({ me });
    let team = board?.teams.find((t) => t.mine) ?? null;
    const of = board?.teams.length ?? 0;
    let ranked = Boolean(team);
    if (board && !team) {
      // Not in the global game (opted out): score the team on its own, without a rank.
      const solo = await getLeaderboard({ me, scope: { kind: 'league', league_id: 'self', name: 'You' }, members: new Set([me]) });
      team = solo?.teams.find((t) => t.mine) ?? null;
      ranked = false;
    }
    const open = await openDraftSeasons();
    const next = open.find((s) => !board || s.season_number > board.season.season_number) ?? null;
    let nextDrafted = false;
    if (next) {
      const { data } = await supabaseAdmin.from('fantasy_rosters').select('roster_id').eq('season_number', next.season_number).eq('stake_address', me).maybeSingle();
      nextDrafted = Boolean(data);
    }
    const strip = team ? { ...team } : null;
    if (strip) delete strip.owner;
    return NextResponse.json({
      signed_in: true,
      season: board?.season ?? null,
      team: strip ? { ...strip, rank: ranked ? strip.rank : null } : null,
      of,
      next: next ? { season_number: next.season_number, starts_at: next.starts_at, draft_locks_at: next.draft_locks_at, drafted: nextDrafted } : null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'my_team_failed', error: message }));
    return NextResponse.json({ error: `Couldn't load your team: ${message}. Try again in a minute.` }, { status: 503 });
  }
}
