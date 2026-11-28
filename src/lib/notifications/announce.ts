/**
 * Admin announcements: one notification to every wallet ADApolis knows, this
 * season's players, or a list of wallets. Server-only. Wallets that switched
 * Announcements off are skipped by notify().
 */

import { randomUUID } from 'crypto';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { draftSeason } from '@/lib/season/fantasy';
import { notify } from './store';

export type Audience = { kind: 'all' } | { kind: 'players' } | { kind: 'wallets'; wallets: string[] };

const STAKE = /^stake1u[02-9ac-hj-np-z]{52}$/;
const PAGE = 1000;

/** Tables that hold a wallet that has used the site (signed in and did something). */
const WALLET_TABLES = ['fantasy_rosters', 'quiz_profiles', 'league_members', 'notification_prefs', 'notifications'] as const;

async function walletsIn(table: string, filter?: { column: string; value: number }): Promise<string[]> {
  const out: string[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabaseAdmin.from(table).select('stake_address').order('stake_address').range(from, from + PAGE - 1);
    if (filter) q = q.eq(filter.column, filter.value);
    const { data, error } = await q;
    // A table from a migration that hasn't been run just contributes nobody.
    if (error) return out;
    out.push(...(data ?? []).map((r: { stake_address: string }) => r.stake_address));
    if (!data || data.length < PAGE) return out;
  }
}

export async function audienceWallets(audience: Audience): Promise<string[]> {
  let wallets: string[] = [];
  if (audience.kind === 'wallets') wallets = audience.wallets;
  else if (audience.kind === 'players') {
    const season = await draftSeason();
    wallets = season ? await walletsIn('fantasy_rosters', { column: 'season_number', value: season.season_number }) : [];
  } else {
    wallets = (await Promise.all(WALLET_TABLES.map((t) => walletsIn(t)))).flat();
  }
  return Array.from(new Set(wallets.map((w) => w.trim()).filter((w) => STAKE.test(w))));
}

export async function sendAnnouncement(audience: Audience, message: { title: string; body: string | null; url: string | null }): Promise<{ audience: number; sent: number }> {
  const wallets = await audienceWallets(audience);
  // One key per announcement: a retry never double-sends to the same wallet.
  const key = `announcement:${randomUUID()}`;
  const sent = await notify(
    wallets.map((stake_address) => ({ stake_address, type: 'announcement' as const, title: message.title, body: message.body, url: message.url, dedupe_key: key }))
  );
  return { audience: wallets.length, sent };
}
