/**
 * Loads everything the trading cards need and caches it for 6 hours (the
 * cron refreshes it). Server-only.
 */

import { loadAll, proposalWindow } from '@/lib/scoring/govscore-v1';
import { blockTimeToEpoch, fetchDRepRegistrationPeriods } from '@/lib/koios/drep-registrations';
import { fetchCurrentEpoch } from '@/lib/koios';
import { toDisplayProfile, uniqueLinks } from '@/lib/metadata/profile-display';
import { cardQuote, quoteSources } from './quote';
import { flavorText } from './flavor';
import { cardImage, getSocialAvatars } from '@/lib/drep-profile/social-avatars';
import { applyOverride, getOverride, getOverrides } from '@/lib/drep-profile/overrides';
import { approvedArt, getCardArt } from '@/lib/art/card-art';
import { artTraits } from '@/lib/art/traits';
import { makeDrepArt } from '@/lib/art/drep-art';
import { artInputFor } from '@/lib/art/inputs';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { draftSeason } from '@/lib/season/fantasy';
import { computeCards, type CardComputation } from './compute';
import { tierFor, type CardDetail, type CardsPayload, type CardSummary } from './types';
import { draftCost, pointsPerStar } from '@/lib/season/draft-cost';
import { loadMomentum } from '@/lib/season/momentum-data';
import { seasonOneStartEpoch, windowForEpoch } from '@/lib/season/points';
import type { Momentum } from '@/lib/season/momentum';
import { loadRationaleQuality, statusFor } from '@/lib/rationale/scores';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface Loaded extends CardComputation {
  computedAt: string;
  currentEpoch: number;
  profiles: Map<string, { bio: string | null; quote: string | null; links: Array<{ label: string; url: string }> }>;
  tallies: Map<string, { yes: number; no: number; abstain: number }>;
}

async function ownership(): Promise<{ rosters: number; picks: Map<string, number> }> {
  const picks = new Map<string, number>();
  try {
    const season = await draftSeason();
    if (!season) return { rosters: 0, picks };
    const { count } = await supabaseAdmin
      .from('fantasy_rosters')
      .select('*', { count: 'exact', head: true })
      .eq('season_number', season.season_number);
    const { data } = await supabaseAdmin
      .from('fantasy_roster_picks')
      .select('drep_id, fantasy_rosters!inner(season_number)')
      .eq('fantasy_rosters.season_number', season.season_number);
    for (const row of data ?? []) picks.set(row.drep_id as string, (picks.get(row.drep_id as string) ?? 0) + 1);
    return { rosters: count ?? 0, picks };
  } catch {
    // Ownership is a nice-to-have; cards still render without it.
    return { rosters: 0, picks };
  }
}

async function load(): Promise<Loaded> {
  const [currentEpoch, dreps, proposalRows, voteRows, scoreRows, periods, own, socials, quality] = await Promise.all([
    fetchCurrentEpoch(),
    loadAll<{
      drep_id: string;
      is_registered: boolean | null;
      amount_lovelace: number | string | null;
      delegator_count: number | null;
      metadata: unknown;
      metadata_fetch_status: string | null;
    }>('dreps', 'drep_id, is_registered, amount_lovelace, delegator_count, metadata, metadata_fetch_status'),
    loadAll<{
      proposal_id: string;
      proposed_epoch: number;
      status: string;
      ratified_epoch: number | null;
      expired_epoch: number | null;
      voting_ends_epoch: number | null;
    }>('proposals', 'proposal_id, proposed_epoch, status, ratified_epoch, expired_epoch, voting_ends_epoch'),
    loadAll<{
      drep_id: string;
      proposal_id: string;
      vote: string;
      block_time: string;
      rationale_url: string | null;
      rationale_hash: string | null;
    }>('votes', 'drep_id, proposal_id, vote, block_time, rationale_url, rationale_hash'),
    loadAll<{
      drep_id: string;
      epoch: number;
      adjusted_govscore: number | null;
      participation_rate: number | null;
      votes_cast: number | null;
      votes_eligible: number | null;
      voting_streak_epochs: number | null;
    }>('drep_scores', 'drep_id, epoch, adjusted_govscore, participation_rate, votes_cast, votes_eligible, voting_streak_epochs'),
    fetchDRepRegistrationPeriods(),
    ownership(),
    getSocialAvatars(),
    loadRationaleQuality(),
  ]);

  const latestEpoch = scoreRows.reduce((m, r) => Math.max(m, r.epoch), 0);
  const latest = new Map(
    scoreRows
      .filter((r) => r.epoch === latestEpoch)
      .map((r) => [
        r.drep_id,
        {
          govscore: r.adjusted_govscore === null ? null : Math.round(r.adjusted_govscore * 10) / 10,
          participation: r.participation_rate,
          votes_cast: r.votes_cast ?? 0,
          votes_eligible: r.votes_eligible ?? 0,
          streak: r.voting_streak_epochs ?? 0,
        },
      ])
  );

  const profiles = new Map<string, { bio: string | null; quote: string | null; links: Array<{ label: string; url: string }> }>();
  const cardDreps = dreps.map((d) => {
    const profile = toDisplayProfile(d.metadata, d.metadata_fetch_status, d.drep_id);
    profiles.set(d.drep_id, { bio: profile.bio, quote: cardQuote(quoteSources(d.metadata)), links: profile.links });
    return {
      drep_id: d.drep_id,
      registered: d.is_registered !== false,
      ada: Number(d.amount_lovelace ?? 0) / 1_000_000,
      delegators: d.delegator_count ?? 0,
      name: profile.name,
      // Their own picture, else the one on the X or GitHub account they linked.
      image: cardImage(profile.image, socials.get(d.drep_id)),
      do_not_list: profile.doNotList,
      profile_complete: Boolean(profile.name && profile.bio && profile.image && profile.links.length > 0),
    };
  });

  const tallies = new Map<string, { yes: number; no: number; abstain: number }>();
  for (const v of voteRows) {
    const t = tallies.get(v.drep_id) ?? { yes: 0, no: 0, abstain: 0 };
    const k = v.vote.toLowerCase() as keyof typeof t;
    if (k in t) t[k]++;
    tallies.set(v.drep_id, t);
  }

  // Momentum for every season from the Preseason on (none before it).
  const momentum = new Map<number, Map<string, Momentum>>();
  const launch = seasonOneStartEpoch();
  if (launch !== null) {
    const windows: number[] = [];
    for (let w = windowForEpoch(launch) - 1; w <= windowForEpoch(currentEpoch); w++) windows.push(w);
    const maps = await Promise.all(windows.map((w) => loadMomentum(w)));
    windows.forEach((w, i) => momentum.set(w, maps[i]));
  }

  const computed = computeCards({
    currentEpoch,
    dreps: cardDreps,
    proposals: proposalRows.map((p) => ({ ...proposalWindow(p), expiration: p.voting_ends_epoch })),
    votes: voteRows.map((v) => ({
      drep_id: v.drep_id,
      proposal_id: v.proposal_id,
      epoch: blockTimeToEpoch(Math.floor(new Date(v.block_time).getTime() / 1000)),
      rationale_url: v.rationale_url,
      rationale_hash: v.rationale_hash,
      rationale_quality: statusFor(quality, v.drep_id, v.proposal_id, v.rationale_hash),
    })),
    periods,
    latest,
    ownership: own,
    momentum,
  });

  return { ...computed, computedAt: new Date().toISOString(), currentEpoch, profiles, tallies };
}

let cache: { data: Loaded; at: number } | null = null;
let inflight: Promise<Loaded> | null = null;

async function getLoaded(force = false): Promise<Loaded> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data;
  if (inflight) return inflight;
  inflight = load()
    .then((data) => {
      cache = { data, at: Date.now() };
      return data;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function getCards(options: { force?: boolean; retired?: boolean } = {}): Promise<CardsPayload> {
  const [data, overrides, art] = await Promise.all([getLoaded(options.force), getOverrides(), getCardArt()]);
  const all = Array.from(data.summaries.values());
  const registered = all.filter((c) => c.registered);
  const perStar = pointsPerStar(registered.map((c) => c.projection));
  // Retired DReps only on request (the Scoreboard's "retired too" view), and only ones that ever voted.
  const shown = options.retired ? all.filter((c) => !c.registered && c.lifetime.votes > 0) : registered;
  return {
    computed_at: data.computedAt,
    current_epoch: data.currentEpoch,
    current_window: data.currentWindow,
    cards: shown.map((c) => {
      const shownProfile = applyOverride(c, overrides.get(c.drep_id));
      return {
        ...shownProfile,
        card_art: approvedArt(art.get(c.drep_id), shownProfile.image),
        draft_cost: draftCost(c.projection, perStar),
        vote_mix: data.tallies.get(c.drep_id) ?? { yes: 0, no: 0, abstain: 0 },
      };
    }),
  };
}

/** Attributes a minted card would carry: the same process stats, frozen at mint time. */
export function cardMetadata(s: CardSummary, seasonLabel: string): Record<string, string | number> {
  const meta: Record<string, string | number> = {
    name: `${s.name ?? s.drep_id.slice(0, 16)} · ADApolis ${seasonLabel}`,
    drep_id: s.drep_id,
    set: seasonLabel,
    rarity: tierFor(s.rank).label,
    card_number: s.rank ? `${s.rank}/${s.total}` : 'unranked',
    govscore: s.govscore ?? 0,
    season_points: s.season.points,
    lifetime_votes: s.lifetime.votes,
    lifetime_points: s.lifetime.points,
    seasons_played: s.lifetime.seasons,
    best_season_points: s.best_points,
    rationale_pct: s.lifetime.rationale_rate === null ? 0 : Math.round(s.lifetime.rationale_rate * 100),
    substantive_pct: s.lifetime.substantive_rate === null ? 0 : Math.round(s.lifetime.substantive_rate * 100),
    archetype: s.archetype?.label ?? 'None',
    class: s.drep_class?.label ?? 'None',
    abilities: s.abilities.map((a) => a.label).join(', ') || 'None',
    rookie: s.rookie ? 'Yes' : 'No',
    // Draft Cost at the moment the card is frozen (season end), 1–5 gold stars.
    draft_cost_stars: s.draft_cost ?? 1,
    // Play stats (Jason, 2026-12-18): the raw numbers games read, so a minted card
    // can be played as it was the season it was minted. Games compute their own
    // effects from these, so rules can be rebalanced without touching cards.
    game_stats_version: 1,
    ada_delegated: Math.round(s.ada),
    delegators: s.delegators,
    participation_pct: s.participation === null ? 0 : Math.round(s.participation * 100),
    early_pct: s.lifetime.early_rate === null ? 0 : Math.round(s.lifetime.early_rate * 100),
    class_id: s.drep_class?.id ?? 'none',
    ability_tiers: s.abilities.map((a) => `${a.id}:${a.tier ?? 1}`).join(',') || 'none',
  };
  return meta;
}

export async function getCardDetail(drepId: string): Promise<CardDetail | null> {
  const [data, override, art] = await Promise.all([getLoaded(), getOverride(drepId), getCardArt()]);
  const base = data.summaries.get(drepId);
  if (!base) return null;
  const perStar = pointsPerStar(Array.from(data.summaries.values()).filter((c) => c.registered).map((c) => c.projection));
  const shownProfile = applyOverride(base, override);
  const summary = {
    ...shownProfile,
    card_art: approvedArt(art.get(drepId), shownProfile.image),
    draft_cost: draftCost(base.projection, perStar),
    vote_mix: data.tallies.get(drepId) ?? { yes: 0, no: 0, abstain: 0 },
  };
  const profile = applyOverride({ image: null, ...(data.profiles.get(drepId) ?? { bio: null, quote: null, links: [] }) }, override);
  // A bio the DRep wrote here replaces the on-chain quote too.
  const own = override?.bio ? cardQuote([override.bio]) : profile.quote;
  return {
    summary,
    seasons: data.lines.get(drepId) ?? [],
    bio: profile.bio,
    quote: own ?? flavorText(summary),
    quote_by: own ? 'drep' : 'adapolis',
    links: uniqueLinks(profile.links),
    votes: data.tallies.get(drepId) ?? { yes: 0, no: 0, abstain: 0 },
    metadata: { ...cardMetadata(summary, summary.season.label), ...artTraitsSafe(summary) },
  };
}

/** Art traits for a card; never lets a drawing error break the profile page. */
function artTraitsSafe(card: CardSummary): Record<string, string | number> {
  try {
    return artTraits(card, card.card_art ? null : makeDrepArt(artInputFor(card)));
  } catch (error) {
    console.error(JSON.stringify({ event: 'art_traits_failed', drep_id: card.drep_id, error: error instanceof Error ? error.message : String(error) }));
    return {};
  }
}

/** The DRep's own on-chain profile (before any edits made on ADApolis). */
export async function getOnchainProfile(drepId: string): Promise<{ image: string | null; bio: string | null; links: Array<{ label: string; url: string }> } | null> {
  const data = await getLoaded();
  const summary = data.summaries.get(drepId);
  if (!summary) return null;
  const profile = data.profiles.get(drepId) ?? { bio: null, links: [] };
  return { image: summary.image, bio: profile.bio, links: profile.links };
}
