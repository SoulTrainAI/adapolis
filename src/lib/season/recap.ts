/**
 * Daily Cardanathon recap in a sports-commentator voice: one Discord post and a
 * short X thread, written from the race data with templates (no AI spend).
 *
 * Process only (Cardinal Rule): it talks about who showed up, explained and
 * voted early, and never says which way anyone voted.
 */

import { DAY_S, displayName, orderAt, type RaceEntrant } from './commentary';
import { X_LIMIT, xLength } from './x-length';
import { X_HANDLE } from '@/lib/site/social';

export interface RecapRacer extends RaceEntrant {
  points: number;
  image?: string | null;
  /** X handle when the DRep lists one and allows tags. */
  x_handle: string | null;
}

export interface RecapInput {
  label: string;
  starts_at: number;
  ends_at: number;
  field: number;
  racers: RecapRacer[];
  proposals: Record<string, { title: string | null; open: boolean }>;
  /** The season that can be drafted now, when it starts after this one: adds a draft call to action near the end. */
  next?: { label: string; starts_at: number; locks_at: number; ends_at: number } | null;
  /** The NFT collection is public, so the closing call to action can point to it. Defaults to whether its WayUp link is set. */
  nfts_live?: boolean;
}

export interface Mover {
  drep_id: string;
  name: string;
  x_handle: string | null;
  from: number;
  to: number;
  gained: number;
  explained: boolean;
  early: boolean;
  voted: boolean;
}

export interface DailyRecap {
  day: number;
  days: number;
  /** The day reported is the season's last. */
  final: boolean;
  discord: string;
  /** X thread: post 1 is the hook (post it with the graphic), each later item a reply; the link is in the last one. Each fits X's 280. */
  x_thread: string[];
  /**
   * The same day as one post that stands on its own (no 🧵, ends with the site link): what
   * the phone share sheet hands to X, which can only start a single post, not a thread.
   */
  x_post: string;
  /** DReps named in the recap, so callers can add their own tags. */
  drep_ids: string[];
  /** The numbers behind the text, for the recap graphic. */
  facts: RecapFacts;
}

export interface RecapFacts {
  /** Unix seconds the standings are taken at. */
  end: number;
  /** Top 10 at `end`, with rank at the start of the day and points gained during it. */
  standings: Array<{ drep_id: string; name: string; image: string | null; points: number; gained: number; from: number; to: number }>;
  movers: Mover[];
  gap: number;
  open: string[];
  best_haul: number;
  next: RecapInput['next'];
}

// Posts always point at the home page (Jason, 2026-12-05): one simple link, and visitors land on the front door first.
const SITE = 'https://www.adapolis.net';

function pick(options: string[], seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return options[h % options.length];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function utcDate(t: number): string {
  return new Date(t * 1000).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function utcClock(t: number): string {
  const d = new Date(t * 1000);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  return `${day} ${d.toISOString().slice(11, 16)} UTC`;
}

/**
 * Recap of season day `day` (1-based): from starts_at + (day − 1) × 24h to the end of
 * that day, or to `now` for the day in progress. Null when no DRep has scored.
 */
export function buildDailyRecap(race: RecapInput, day: number, now = Math.floor(Date.now() / 1000)): DailyRecap | null {
  const days = Math.max(1, Math.round((race.ends_at - race.starts_at) / DAY_S));
  if (day < 1 || day > days || !race.racers.length) return null;
  const start = race.starts_at + (day - 1) * DAY_S;
  const end = Math.min(start + DAY_S, race.ends_at, Math.max(now, start + 1));
  const final = day === days && now >= race.ends_at;
  const seed = `${race.label}:${day}`;
  const byId = new Map(race.racers.map((r) => [r.drep_id, r]));
  const name = (id: string) => displayName(byId.get(id)!);
  const tag = (id: string) => {
    const r = byId.get(id)!;
    return r.x_handle ? `${name(id)} @${r.x_handle}` : name(id);
  };

  const standing = orderAt(race.racers, end);
  const before = orderAt(race.racers, start);
  if (!standing.length || standing[0].points === 0) return null;
  const rankBefore = new Map(before.map((r, i) => [r.drep_id, i + 1]));
  const dayEvents = (r: RecapRacer) => r.events.filter((e) => e.t > start && e.t <= end);

  const [leader, second, third] = standing;
  const gap = second ? leader.points - second.points : leader.points;
  const leaderRacer = byId.get(leader.drep_id)!;
  const leaderLastVote = [...leaderRacer.events].reverse().find((e) => e.kind === 'votes' && e.t <= end)?.t ?? null;
  const idleDays = leaderLastVote === null ? null : Math.floor((end - leaderLastVote) / DAY_S);
  const newLeader = rankBefore.get(leader.drep_id) !== 1;

  const movers: Mover[] = standing
    .map((r, i) => {
      const evs = dayEvents(byId.get(r.drep_id)!);
      return {
        drep_id: r.drep_id,
        name: name(r.drep_id),
        x_handle: byId.get(r.drep_id)!.x_handle,
        from: rankBefore.get(r.drep_id) ?? standing.length,
        to: i + 1,
        gained: evs.reduce((s, e) => s + e.pts, 0),
        explained: evs.some((e) => e.kind === 'rationales'),
        early: evs.some((e) => e.kind === 'early'),
        voted: evs.some((e) => e.kind === 'votes'),
      };
    })
    .filter((m) => m.from - m.to >= 3 && m.gained > 0)
    .sort((a, b) => b.from - b.to - (a.from - a.to) || b.gained - a.gained)
    .slice(0, 3);

  // Best haul from a single vote today: a vote's points (vote, rationale, quality, early) share its timestamp.
  const actionHauls = race.racers.flatMap((r) => {
    const byVote = new Map<number, number>();
    for (const e of dayEvents(r)) if (e.kind !== 'streak' && e.kind !== 'missed') byVote.set(e.t, (byVote.get(e.t) ?? 0) + e.pts);
    return Array.from(byVote.values());
  });
  const bestHaul = actionHauls.length ? Math.max(...actionHauls) : 0;

  const streaks = standing
    .slice(0, 5)
    .map((r) => ({ id: r.drep_id, run: Math.max(0, ...dayEvents(byId.get(r.drep_id)!).filter((e) => e.kind === 'streak').map((e) => e.run ?? 0)) }))
    .filter((s) => s.run >= 3)
    .sort((a, b) => b.run - a.run);

  const missedBy = race.racers.filter((r) => dayEvents(r).some((e) => e.kind === 'missed')).length;
  const votedTitles = new Map<string, number>();
  for (const r of race.racers) for (const e of dayEvents(r)) if (e.kind === 'votes' && e.proposal_id) votedTitles.set(e.proposal_id, (votedTitles.get(e.proposal_id) ?? 0) + 1);
  const busiest = Array.from(votedTitles.entries()).sort((a, b) => b[1] - a[1])[0];
  const busiestTitle = busiest ? race.proposals[busiest[0]]?.title ?? null : null;
  const short = (t: string) => (t.length > 70 ? `${t.slice(0, 69).trimEnd()}…` : t);
  const open = Object.values(race.proposals).filter((p) => p.open && p.title).map((p) => short(p.title as string));

  const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
  const how = (m: Mover) =>
    !m.voted ? 'a streak bonus' : m.early && m.explained ? 'an early vote *and* a rationale' : m.explained ? 'a vote with a rationale' : m.early ? 'an early vote' : 'votes on the board';
  const header = final ? `🏁 **CARDANATHON · FULL TIME · ${race.label}**` : `🎙️ **CARDANATHON DAILY · ${race.label}, Day ${day} of ${days}**`;
  const clock = final ? '*The season is over. Final standings below.*' : day >= days - 1 ? `*Final day! Whistle: ${utcClock(race.ends_at)}*` : `*${plural(days - day, 'day')} to go · whistle ${utcClock(race.ends_at)}*`;

  /* ---- Discord ---- */
  const d: string[] = [header, clock, ''];
  if (final) {
    d.push(`🏆 **${name(leader.drep_id)}** takes the ${race.label} with **${leader.points}**${second ? `, ${gap === 0 ? 'level with' : `${gap} clear of`} ${name(second.drep_id)} (${second.points})` : ''}.`);
    if (third) d.push(`🥉 ${name(third.drep_id)} completes the podium on ${third.points}.`);
  } else {
    const leadLine = newLeader
      ? `👑 **New leader!** ${pick(['', 'What a swing: ', 'Change at the top: '], seed)}**${name(leader.drep_id)}** takes over at **${leader.points}**.`
      : `🥇 **${name(leader.drep_id)}** ${pick(['holds the lead', 'stays on top', 'keeps the yellow jersey'], seed)} at **${leader.points}**${
          idleDays !== null && idleDays >= 3 ? `, but hasn't voted in ${plural(idleDays, 'day')}. That lead is starting to look like a sitting target.` : '.'
        }`;
    d.push(leadLine);
    if (second) d.push(`${gap <= 20 ? '🔥' : '📈'} **${name(second.drep_id)}** sits 2nd on ${second.points}, ${gap === 0 ? 'dead level' : `just ${plural(gap, 'point')} back`}.${third ? ` ${name(third.drep_id)} (${third.points}) is next in line.` : ''}`);
  }
  if (streaks.length) d.push(`⚡ ${streaks.map((s) => `${name(s.id)} runs the streak to ${s.run}`).join(', ')}.`);
  if (movers.length) {
    d.push('', '🚀 **Moves of the day**');
    for (const m of movers) d.push(`• **${m.name}** climbs **${ordinal(m.from)} → ${ordinal(m.to)}** with ${how(m)}: +${m.gained}.`);
  }
  if (busiestTitle && busiest[1] >= 2) d.push('', `🗳️ Busiest booth: **${short(busiestTitle)}** (${plural(busiest[1], 'racer')} voted).`);
  if (!final && open.length) {
    d.push('', `📋 **Still open, still worth points:** ${open.slice(0, 5).join(' · ')}`);
    if (bestHaul > 0) d.push(`One vote paid up to **${bestHaul}** today.${gap <= bestHaul && second ? ' The lead is in reach of a single well-explained vote.' : ''}`);
  }
  if (missedBy) d.push('', `⏸️ ${plural(missedBy, 'racer')} let an action close without a vote. No points, and the streak resets.`);
  // In the last two days, and at full time, point people at the next draft while it's open.
  const next = race.next && race.next.starts_at >= race.ends_at - DAY_S && day >= days - 1 && race.next.locks_at > end ? race.next : null;
  if (next) {
    d.push(
      '',
      `🏟️ **Next up: the ${next.label}** kicks off ${final ? 'now' : `right after the whistle (${utcClock(next.starts_at)})`} and runs to ${utcDate(next.ends_at)}.`,
      `Draft 5 DReps with 10 ⭐, free with any Cardano wallet. Rosters lock ${utcClock(next.locks_at)}.`
    );
  }
  d.push('', `📊 ${race.field} DReps on the board. Points come from showing up, explaining and voting early, never from which way anyone votes.`, `👉 ${SITE}`);

  /* ---- X: a short thread. Post 1 is the hook (no link, for reach); the link goes last. ---- */
  const left = days - day;
  // The season end is weeks away for most of the race: a weekday alone ("Mon") would read as this coming Monday.
  const whistle = race.ends_at - end <= 6 * DAY_S ? utcClock(race.ends_at) : `${utcDate(race.ends_at)} (${utcClock(race.ends_at).slice(4)})`;
  const L = name(leader.drep_id);
  const idle = idleDays !== null && idleDays >= 3 ? idleDays : null;
  const oneVoteFlip = !final && !!second && gap > 0 && bestHaul > 0 && gap <= bestHaul;
  const headline = final
    ? `🏆 FULL TIME! ${L} wins the ${race.label}!`
    : newLeader
      ? pick([`👑 Change at the top! ${L} grabs the lead.`, `👑 We have a new leader: ${L} takes over!`, `👑 Shake-up at the summit! ${L} storms into 1st.`], seed)
      : second && gap === 0
        ? '😱 Dead heat at the top!'
        : idle !== null
          ? `😴 ${L} still leads, but hasn't voted in ${plural(idle, 'day')}. The pack is circling 🦈`
          : oneVoteFlip
            ? pick(['🔥 Tight at the top: one good vote could flip it.', '🔥 Neck and neck! A single early, explained vote could change the leader.'], seed)
            : second && gap >= 40
              ? pick([`🚀 ${L} is running away with it.`, `🚀 ${L} opens up a ${gap}-point cushion.`], seed)
              : pick([`🥇 ${L} defends the top spot for another day.`, `🥇 ${L} hangs on to the lead.`, `🥇 ${L} still out in front.`], seed);
  const medals = ['🥇', '🥈', '🥉'];
  const podium = (withTags: boolean, count: number) =>
    standing.slice(0, count).map((r, i) => `${medals[i]} ${withTags ? tag(r.drep_id) : name(r.drep_id)} · ${r.points}`);
  const kicker = final
    ? 'What a season. The story of it 🧵👇'
    : day === days
      ? 'FINAL DAY. Everything is on the line 🧵👇'
      : `${plural(left, 'day')} to go. Here's how today went 🧵👇`;
  const title = final ? `🏁 CARDANATHON · ${race.label.toUpperCase()} · FULL TIME` : `🏁 CARDANATHON · Day ${day} of ${days}`;
  const hook = (withTags: boolean, count: number) => [title, '', headline, '', ...podium(withTags, count), '', kicker, '', '#Cardano #DRep'].join('\n');
  // Long names and handles can push post 1 past X's limit: drop the tags, then 3rd place, before ever cutting text.
  const post1 = [hook(true, 3), hook(false, 3), hook(false, 2)].find((t) => xLength(t) <= X_LIMIT) ?? hook(false, 1);

  const thread: string[] = [post1];

  const standalone = (withTags: boolean, count: number) =>
    [title, '', headline, '', ...podium(withTags, count), '', `Full race, every DRep 👉 ${SITE}`, '', '#Cardano #DRep'].join('\n');
  const xPost = [standalone(true, 3), standalone(false, 3), standalone(false, 2)].find((t) => xLength(t) <= X_LIMIT) ?? standalone(false, 1);

  const how2 = (m: Mover) =>
    !m.voted ? 'streak bonus' : m.early && m.explained ? 'an early vote + rationale' : m.explained ? 'a vote with a rationale' : m.early ? 'an early vote' : 'votes';
  const action: string[] = [];
  if (movers.length) {
    action.push(pick(['🚀 MOVES OF THE DAY', '📈 CLIMBERS', '🚀 WHO MOVED'], seed + 'm'), '');
    for (const m of movers) action.push(`${m.x_handle ? `@${m.x_handle}` : m.name} ${ordinal(m.from)} → ${ordinal(m.to)} (+${m.gained}, ${how2(m)})`);
  }
  if (streaks.length) {
    if (action.length) action.push('');
    action.push(...streaks.slice(0, 2).map((st) => `⚡ ${name(st.id)} runs the voting streak to ${st.run}`));
  }
  if (missedBy) {
    if (action.length) action.push('');
    action.push(`💔 ${plural(missedBy, 'DRep')} let an action close without voting. Streak gone.`);
  }
  if (action.length) {
    const text = action.join('\n');
    thread.push(xLength(text) <= X_LIMIT ? text : action.filter((l) => !l.startsWith('⚡')).join('\n'));
  }

  if (!final) {
    const stakes: string[] = [];
    if (open.length) stakes.push(open.length === 1 ? '🗳️ 1 governance action still open: one more chance to climb.' : `🗳️ ${open.length} governance actions still open. Every one is a chance to climb.`);
    if (busiestTitle && busiest[1] >= 2) stakes.push('', `Busiest booth today: ${short(busiestTitle)} (${busiest[1]} DReps voted)`);
    stakes.push(
      '',
      pick(
        [
          'How to score: vote, vote early, explain why. Which way you vote never counts 🤝',
          'Points come from showing up, voting early and explaining why. Never from which side you pick 🤝',
          'The rules: turn up, vote early, publish your rationale. Yes, no or abstain all score the same 🤝',
        ],
        seed + 's'
      ),
      '',
      `⏱️ Season ends ${whistle}`
    );
    thread.push(stakes.join('\n'));
  }

  if (next) {
    thread.push(
      [
        `🏟️ Next up: the ${next.label.toUpperCase()} ${final ? 'is live' : `kicks off right after the whistle (${utcClock(next.starts_at)})`} and runs to ${utcDate(next.ends_at)}.`,
        '',
        `Draft 5 DReps with 10 ⭐, free with any Cardano wallet. Rosters lock ${utcClock(next.locks_at)}. Get your team in at the link below 👇`,
      ].join('\n')
    );
  }
  // Every thread ends with the same call to action (Jason, 2026-12-11); the NFT line joins once the collection is public.
  thread.push(closingCta(race.nfts_live ?? !!process.env.NEXT_PUBLIC_WAYUP_COLLECTION_URL));

  return {
    day,
    days,
    final,
    discord: d.join('\n'),
    x_thread: thread,
    x_post: xPost,
    facts: {
      end,
      standings: standing.slice(0, 10).map((r, i) => ({
        drep_id: r.drep_id,
        name: name(r.drep_id),
        image: byId.get(r.drep_id)!.image ?? null,
        points: r.points,
        gained: dayEvents(byId.get(r.drep_id)!).reduce((sum, e) => sum + e.pts, 0),
        from: rankBefore.get(r.drep_id) ?? standing.length,
        to: i + 1,
      })),
      movers,
      gap,
      open,
      best_haul: bestHaul,
      next,
    },
    drep_ids: Array.from(new Set([leader.drep_id, second?.drep_id, third?.drep_id, ...streaks.map((s) => s.id), ...movers.map((m) => m.drep_id)].filter((v): v is string => !!v))),
  };
}

/** Last post of every X thread: follow, then what to do on the site. */
export function closingCta(nftsLive: boolean): string {
  return [
    `📣 Follow ${X_HANDLE} for daily Cardano governance updates`,
    '',
    `On ${SITE}:`,
    '🔎 Deep-dive on every DRep',
    '💘 Take the DRep Match-maker quiz to find the DRep who shares your values',
    '🏁 Play Cardanathon for free',
    ...(nftsLive ? ['🖼️ Explore the NFT collection'] : []),
  ].join('\n');
}

/** The last finished day of the race (the final day once it has ended); 0 before day 1 is over. */
export function lastFullDay(race: Pick<RecapInput, 'starts_at' | 'ends_at'>, now: number): number {
  const until = Math.min(now, race.ends_at);
  const days = Math.round((race.ends_at - race.starts_at) / DAY_S);
  return until >= race.ends_at ? days : Math.floor((until - race.starts_at) / DAY_S);
}
