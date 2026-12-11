import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminConfig, currentAdmin } from '@/lib/admin/auth';
import { notify } from '@/lib/notifications/store';
import { audienceWallets, sendAnnouncement, type Audience } from '@/lib/notifications/announce';
import { runOverviews } from '@/lib/overview/generate';
import { openReports, resolveReport } from '@/lib/overview/data';
import { isSameOriginJson } from '@/lib/auth/same-origin';
import { getCardArt } from '@/lib/art/card-art';
import { getRace } from '@/lib/season/race';
import { buildDailyRecap, lastFullDay } from '@/lib/season/recap';
import { nextSeasonFor } from '@/lib/season/recap-data';
import { listLeads, redraftLead, runOutreachScan, updateLead } from '@/lib/outreach/scan';
import {
  editUnclaimedProfile,
  logAction,
  getProfileRow,
  moderateCardArt,
  moderateProfile,
  recentActions,
  renameLeague,
  renameTeam,
  searchLeagues,
  searchTeams,
} from '@/lib/admin/actions';

export const dynamic = 'force-dynamic';

const forbidden = () => NextResponse.json({ error: 'Admins only. Sign in with a wallet listed in ADMIN_STAKE_ADDRESSES.' }, { status: 403 });

/** GET ?view=me|teams|leagues|profile|log|reports|recap|outreach&q=… (recap: &day=today for the day so far; outreach: &status=new|replied|dismissed) */
export async function GET(request: Request) {
  const admin = currentAdmin();
  const params = new URL(request.url).searchParams;
  const view = params.get('view') ?? 'me';
  if (view === 'me') return NextResponse.json({ admin: admin !== null, config: adminConfig() });
  if (!admin) return forbidden();
  const q = (params.get('q') ?? '').trim().slice(0, 100);
  try {
    if (view === 'teams') return NextResponse.json({ teams: q.length >= 2 ? await searchTeams(q) : [] });
    if (view === 'leagues') return NextResponse.json({ leagues: q.length >= 2 ? await searchLeagues(q) : [] });
    if (view === 'profile') return NextResponse.json({ profile: await getProfileRow(q), card_art: (await getCardArt(true)).get(q) ?? null });
    if (view === 'log') return NextResponse.json({ log: await recentActions() });
    if (view === 'reports') return NextResponse.json({ reports: await openReports() });
    if (view === 'recap') {
      const race = await getRace();
      const full = lastFullDay(race, race.now);
      const days = Math.round((race.ends_at - race.starts_at) / 86_400);
      const day = params.get('day') === 'today' ? Math.min(full + 1, days) : full;
      const recap = buildDailyRecap({ ...race, next: await nextSeasonFor(race).catch(() => null) }, day, race.now);
      return NextResponse.json({ recap, full_day: full, today: Math.min(full + 1, days) });
    }
    if (view === 'outreach') {
      const status = params.get('status');
      return NextResponse.json(await listLeads(status === 'replied' || status === 'dismissed' ? status : 'new'));
    }
    if (view === 'audience') {
      const kind = params.get('kind');
      const audience: Audience = kind === 'players' ? { kind: 'players' } : { kind: 'all' };
      return NextResponse.json({ count: (await audienceWallets(audience)).length });
    }
    return NextResponse.json({ error: 'Unknown view.' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rename_team'), roster_id: z.string().uuid(), name: z.string().max(40).nullable(), reason: z.string().max(300) }),
  z.object({ action: z.literal('rename_league'), league_id: z.string().uuid(), name: z.string().min(3).max(40), reason: z.string().max(300) }),
  z.object({
    action: z.literal('moderate_profile'),
    drep_id: z.string(),
    hide_image: z.boolean().optional(),
    hide_bio: z.boolean().optional(),
    note: z.string().max(300),
  }),
  z.object({ action: z.literal('moderate_card_art'), drep_id: z.string(), removed: z.boolean(), note: z.string().max(300) }),
  z.object({ action: z.literal('edit_unclaimed_profile'), drep_id: z.string(), profile: z.unknown() }),
  z.object({ action: z.literal('run_job'), job: z.enum(['full', 'votes']) }),
  z.object({ action: z.literal('test_notification') }),
  z.object({
    action: z.literal('announce'),
    audience: z.enum(['all', 'players', 'wallets']),
    wallets: z.array(z.string().regex(/^stake1u[02-9ac-hj-np-z]{52}$/)).max(500).optional(),
    title: z.string().trim().min(3).max(200),
    body: z.string().trim().max(2000).optional(),
    url: z.string().trim().max(500).regex(/^(\/|https:\/\/)/).optional().or(z.literal('')),
  }),
  z.object({ action: z.literal('generate_overview'), drep_id: z.string().regex(/^drep1[02-9ac-hj-np-z]{20,100}$/) }),
  z.object({ action: z.literal('resolve_report'), id: z.number().int().positive(), accept: z.boolean() }),
  z.object({ action: z.literal('outreach_scan') }),
  z.object({
    action: z.literal('outreach_update'),
    id: z.number().int().positive(),
    status: z.enum(['new', 'replied', 'dismissed']).optional(),
    draft: z.string().max(4000).optional(),
  }),
  z.object({ action: z.literal('outreach_redraft'), id: z.number().int().positive() }),
]);

export async function POST(request: Request) {
  if (!isSameOriginJson(request)) return NextResponse.json({ error: 'Bad request origin.' }, { status: 400 });
  const admin = currentAdmin();
  if (!admin) return forbidden();
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const b = parsed.data;
  try {
    if (b.action === 'rename_team') await renameTeam(admin, b.roster_id, b.name?.trim() || null, b.reason);
    else if (b.action === 'rename_league') await renameLeague(admin, b.league_id, b.name.trim(), b.reason);
    else if (b.action === 'moderate_profile') await moderateProfile(admin, b.drep_id, { hide_image: b.hide_image, hide_bio: b.hide_bio, note: b.note });
    else if (b.action === 'moderate_card_art') await moderateCardArt(admin, b.drep_id, { removed: b.removed, note: b.note });
    else if (b.action === 'edit_unclaimed_profile') await editUnclaimedProfile(admin, b.drep_id, b.profile);
    else if (b.action === 'generate_overview') {
      await logAction(admin, 'generate_overview', b.drep_id, {});
      const r = await runOverviews({ only: b.drep_id });
      if (r.errors) throw new Error(r.last_error ?? 'Overview failed.');
      return NextResponse.json({ ok: true, result: r });
    } else if (b.action === 'resolve_report') {
      const drep = await resolveReport(b.id, b.accept);
      await logAction(admin, b.accept ? 'accept_overview_report' : 'dismiss_overview_report', drep, { report: b.id });
    } else if (b.action === 'outreach_scan') {
      const result = await runOutreachScan();
      // Only the run's totals go in the public log, never whose posts were looked at.
      await logAction(admin, 'outreach_scan', 'conversation finder', { judged: result.judged, new_leads: result.new_leads, spent_usd: result.spent_usd });
      return NextResponse.json({ ok: true, result });
    } else if (b.action === 'outreach_update') {
      await updateLead(b.id, { status: b.status, draft: b.draft });
    } else if (b.action === 'outreach_redraft') {
      return NextResponse.json({ ok: true, draft: await redraftLead(b.id) });
    } else if (b.action === 'test_notification') {
      const sent = await notify([
        {
          stake_address: admin,
          type: 'season_update',
          title: '📣 Test: the Cardanathon commentary booth is live!',
          body: '🎙️ If you can read this, notifications work end to end.',
          url: '/notifications',
          dedupe_key: `test:${Date.now()}`,
        },
      ]);
      if (sent === 0) throw new Error('Nothing was sent: the "Season update" type is switched off in your notification settings.');
    } else if (b.action === 'announce') {
      const audience: Audience = b.audience === 'wallets' ? { kind: 'wallets', wallets: b.wallets ?? [] } : { kind: b.audience };
      if (audience.kind === 'wallets' && audience.wallets.length === 0) throw new Error('Add at least one stake address (stake1u…).');
      const result = await sendAnnouncement(audience, { title: b.title, body: b.body || null, url: b.url || null });
      await logAction(admin, 'announce', b.audience, { title: b.title, ...result });
      return NextResponse.json({ ok: true, result });
    } else if (b.action === 'run_job') {
      const secret = process.env.CRON_SECRET?.trim();
      if (!secret) throw new Error('CRON_SECRET is not set in Railway.');
      const path = b.job === 'full' ? '/api/cron' : '/api/cron/votes';
      await logAction(admin, 'run_job', path, {});
      // Runs the same endpoint Railway's cron calls, server to server; the secret never reaches the browser.
      // The app's own port: the public address the request came in on isn't reachable from inside the container.
      const self = `http://127.0.0.1:${process.env.PORT ?? '3000'}`;
      const res = await fetch(new URL(path, self), { method: 'POST', headers: { Authorization: `Bearer ${secret}` } });
      if (!res.ok && res.status !== 202) throw new Error(`${path} returned HTTP ${res.status}.`);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
