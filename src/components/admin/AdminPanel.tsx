'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Loader2, Search, ShieldCheck } from 'lucide-react';
import { openGetStarted } from '@/components/auth/GetStartedGuide';
import { X_LIMIT, xLength } from '@/lib/season/x-length';

type Json = Record<string, unknown>;

async function api(path: string, body?: Json): Promise<Json> {
  const res = await fetch(`/api/admin/panel${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
  return data;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

type MintAdmin = {
  configured: boolean;
  policy_address?: string;
  tada?: number;
  royalty_address?: string;
  sandbox_policy_id?: string;
  policies?: Array<{ collection: string; policy_id: string; closes_at: string; royalty_tx_hash: string | null }>;
  minted?: number;
  pending?: number;
  error?: string;
  problem?: string | null;
};

/** Testnet (Preprod) minting: the policy wallet, its test ADA, and the sandbox royalty setup. */
function MintCard() {
  const [info, setInfo] = useState<MintAdmin | null>(null);
  const [msg, setMsg] = useState('');
  const load = () =>
    fetch('/api/admin/mint')
      .then((r) => r.json() as Promise<MintAdmin>)
      .then(setInfo)
      .catch((e: Error) => setMsg(e.message));
  useEffect(() => {
    load();
  }, []);
  async function royalty() {
    setMsg('Minting the royalty token…');
    const res = await fetch('/api/admin/mint', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'royalty' }) });
    const body = (await res.json()) as { tx_hash?: string; error?: string };
    setMsg(body.tx_hash ? `Royalty set: tx ${body.tx_hash}` : body.error ?? `HTTP ${res.status}`);
    load();
  }
  const sandbox = info?.policies?.find((p) => p.collection === 'sandbox');
  return (
    <Card title="Testnet minting (Preprod)">
      {!info ? (
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      ) : !info.configured ? (
        <p className="text-sm text-slate-300">Off. {info.problem ?? 'Add MINT_POLICY_SKEY to Railway to switch it on.'}</p>
      ) : (
        <div className="space-y-2 text-sm text-slate-300">
          {info.error && <p className="text-rose-300">{info.error}</p>}
          <p>
            Policy wallet <span className="break-all font-mono text-xs text-white">{info.policy_address}</span> holds <strong className="text-white">{info.tada ?? 0} tADA</strong>
            {(info.tada ?? 0) < 3 && ' (send about 5 tADA from the faucet before setting the royalty)'}.
          </p>
          <p>
            Sandbox policy <span className="break-all font-mono text-xs text-white">{info.sandbox_policy_id}</span>
          </p>
          <p>
            Royalty: {sandbox?.royalty_tx_hash ? <span className="text-emerald-300">set (5% to {info.royalty_address?.slice(0, 20)}…)</span> : 'not set yet'} · {info.minted ?? 0} minted · {info.pending ?? 0} confirming
          </p>
          {!sandbox?.royalty_tx_hash && (
            <button onClick={royalty} className={`${btn} bg-violet-600 text-white`}>
              Set the sandbox royalty (5%)
            </button>
          )}
          {msg && <p className="text-violet-200">{msg}</p>}
        </div>
      )}
    </Card>
  );
}

type Recap = { day: number; days: number; final: boolean; discord: string; x_thread: string[] };

/** The daily commentator recap, ready to copy into X (the Discord version posts itself when feeds are on). */
function RecapCard() {
  const [which, setWhich] = useState<'full' | 'today'>('full');
  const [recap, setRecap] = useState<Recap | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => {
    setRecap(undefined);
    api(`?view=recap${which === 'today' ? '&day=today' : ''}`)
      .then((r) => setRecap((r.recap as Recap | null) ?? null))
      .catch((e: Error) => setError(e.message));
  }, [which]);
  const copy = (label: string, text: string) =>
    navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    });
  const graphicUrl = `/api/cardanathon/recap?day=${which === 'today' ? 'today' : recap?.day ?? ''}`;
  const fileName = `cardanathon-day-${recap?.day ?? 'latest'}.png`;
  // The graphic is fetched as soon as the recap loads, so a tap can open the share sheet straight away:
  // phones (iPhone especially) refuse to share if the tap waits on a download first, and the button looked dead.
  const [file, setFile] = useState<File | null>(null);
  const [saveMsg, setSaveMsg] = useState('');
  useEffect(() => {
    setFile(null);
    setSaveMsg('');
    if (!recap) return;
    let live = true;
    fetch(graphicUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`The graphic didn't load (HTTP ${res.status}). Switch days and back, or try again in a minute.`);
        return res.blob();
      })
      .then((blob) => live && setFile(new File([blob], fileName, { type: 'image/png' })))
      .catch((e: Error) => live && setSaveMsg(e.message));
    return () => {
      live = false;
    };
  }, [recap, graphicUrl, fileName]);
  const canShare = (data: ShareData) => {
    try {
      return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (typeof navigator.canShare !== 'function' || navigator.canShare(data));
    } catch {
      return false;
    }
  };
  // Phones (Android and iPhone alike) get the share sheet: it works inside the installed app, where downloads
  // land in a Downloads folder X's photo picker doesn't show and press-and-hold offers no save.
  const isPhone = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const canCopyImage = typeof window !== 'undefined' && typeof window.ClipboardItem === 'function' && typeof navigator.clipboard?.write === 'function';
  const shareErr = (e: unknown) => {
    if (e instanceof DOMException && e.name === 'AbortError') return; // closed the sheet
    setSaveMsg(`Couldn't open the share sheet (${e instanceof Error ? e.message : String(e)}). Try Copy image instead.`);
  };
  /** Image + first X post to the share sheet: pick X and the post opens with both. Nothing is awaited before it, so the tap still counts. */
  function postToX() {
    if (!file || !recap) return;
    setSaveMsg('');
    navigator.share({ files: [file], text: recap.x_thread[0] }).catch(shareErr);
  }
  /** Phones: the share sheet with just the image (iPhone: Save Image; Android: Photos). Computers: a normal download. */
  function saveGraphic() {
    if (!file) return;
    setSaveMsg('');
    if (isPhone && canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(shareErr);
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  /** The image on the clipboard: in X, paste it into the post (on a Pixel, Gboard's clipboard shows it too). */
  function copyImage() {
    if (!file) return;
    setSaveMsg('');
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': file })])
      .then(() => setSaveMsg('Image copied. In X, start a post, press and hold in the text box and tap Paste (or pick it from the keyboard’s clipboard).'))
      .catch((e: unknown) => setSaveMsg(`Couldn't copy the image (${e instanceof Error ? e.message : String(e)}). Use Post to X instead.`));
  }
  const blocks: Array<[string, string | null | undefined]> = recap
    ? [
        ...recap.x_thread.map((t, i): [string, string] => [
          i === 0 ? `X thread 1/${recap.x_thread.length} · post with the graphic` : `X thread ${i + 1}/${recap.x_thread.length} · reply${i === recap.x_thread.length - 1 ? ' with the link' : ''}`,
          t,
        ]),
        ['Discord', recap.discord],
      ]
    : [];
  return (
    <Card title="Daily recap">
      <div className="flex flex-wrap gap-2">
        {(['full', 'today'] as const).map((w) => (
          <button key={w} onClick={() => setWhich(w)} aria-pressed={which === w} className={`${btn} ${which === w ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200'}`}>
            {w === 'full' ? 'Last full day' : 'Today so far'}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-rose-300">{error}</p>}
      {recap === undefined && !error && <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
      {recap === null && <p className="text-sm text-slate-400">No recap yet: the race needs a full day with points.</p>}
      {recap && <p className="text-sm text-slate-400">Day {recap.day} of {recap.days}{recap.final ? ' · full time' : ''}. The Discord version posts to #season-feed on its own when feeds are on.</p>}
      {recap && (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG, shown as is */}
          <img src={graphicUrl} alt={`Cardanathon recap graphic, day ${recap.day}`} className="w-full rounded-lg border border-slate-700" />
          <div className="flex flex-wrap gap-2">
            {!file ? (
              <span className={`${btn} inline-flex items-center gap-2 bg-slate-800 text-slate-300`}>
                <Loader2 className="h-4 w-4 animate-spin" /> Preparing graphic…
              </span>
            ) : (
              <>
                {canShare({ files: [file], text: recap.x_thread[0] }) && (
                  <button type="button" onClick={postToX} className={`${btn} bg-violet-600 text-white`}>
                    Post to X (graphic + post 1)…
                  </button>
                )}
                <button type="button" onClick={saveGraphic} className={`${btn} bg-slate-800 text-slate-200`}>
                  {isPhone ? 'Save to photos…' : 'Download graphic'}
                </button>
                {canCopyImage && (
                  <button type="button" onClick={copyImage} className={`${btn} bg-slate-800 text-slate-200`}>
                    Copy image
                  </button>
                )}
              </>
            )}
          </div>
          {saveMsg && <p className="text-sm text-violet-200">{saveMsg}</p>}
          {isPhone && file && (
            <p className="text-xs text-slate-500">
              Quickest: Post to X, then pick X in the share sheet. The post opens with the graphic and post 1 filled in; add the rest of the
              thread as replies. Save to photos opens the same sheet: on Android tap Photos, on iPhone tap Save Image.
            </p>
          )}
        </div>
      )}
      {blocks
        .filter((b): b is [string, string] => !!b[1])
        .map(([label, text]) => (
          <div key={label} className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-200">
                {label} {label.startsWith('X') && <span className={`font-normal ${xLength(text) > X_LIMIT ? 'text-rose-300' : 'text-slate-400'}`}>· {xLength(text)}/{X_LIMIT}</span>}
              </span>
              <button onClick={() => copy(label, text)} className={`${btn} bg-slate-800 text-slate-200`}>
                {copied === label ? 'Copied' : 'Copy'}
              </button>
            </div>
            <textarea readOnly value={text} rows={Math.min(14, text.split('\n').length + 1)} className={`${input} font-mono text-xs`} />
          </div>
        ))}
    </Card>
  );
}

type Lead = {
  id: number;
  source: 'forum' | 'reddit';
  url: string;
  title: string;
  author: string;
  excerpt: string;
  posted_at: string;
  relevance: number;
  reason: string | null;
  feature: string | null;
  draft: string | null;
};
type OutreachRun = { ran_at: string; scanned: number; judged: number; new_leads: number; spent_usd: number; warnings: string[] };
type LeadStatus = 'new' | 'replied' | 'dismissed';

function ago(iso: string): string {
  const h = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000));
  return h < 1 ? 'just now' : h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

/** Conversations worth joining, each with a drafted reply. Nothing posts by itself: copy, open the thread, post, mark replied. */
function OutreachCard() {
  const [tab, setTab] = useState<LeadStatus>('new');
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [lastRun, setLastRun] = useState<OutreachRun | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(() => {
    api(`?view=outreach&status=${tab}`)
      .then((r) => {
        setLeads((r.leads as Lead[]) ?? []);
        setCounts((r.counts as Record<string, number>) ?? {});
        setLastRun((r.last_run as OutreachRun | null) ?? null);
      })
      .catch((e: Error) => {
        setLeads([]);
        setMsg({ kind: 'error', text: e.message });
      });
  }, [tab]);
  useEffect(() => {
    setLeads(null);
    load();
  }, [load]);

  async function act(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ kind: 'ok', text: ok });
      load();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }
  const scan = () =>
    act('scan', async () => {
      const r = await api('', { action: 'outreach_scan' });
      const res = r.result as OutreachRun;
      setMsg({ kind: 'ok', text: `Looked at ${res.judged} new post${res.judged === 1 ? '' : 's'}, found ${res.new_leads} worth answering. Cost $${res.spent_usd.toFixed(4)}.` });
    });
  const textOf = (l: Lead) => drafts[l.id] ?? l.draft ?? '';
  const setStatus = (l: Lead, status: LeadStatus, ok: string) =>
    act(`s${l.id}`, () => api('', { action: 'outreach_update', id: l.id, status, ...(drafts[l.id] !== undefined ? { draft: drafts[l.id] } : {}) }), ok);
  const copyAndOpen = async (l: Lead) => {
    await navigator.clipboard.writeText(textOf(l)).catch(() => undefined);
    window.open(l.url, '_blank', 'noopener,noreferrer');
    setMsg({ kind: 'ok', text: 'Reply copied. Paste it in the thread, then tap "Mark replied".' });
  };
  const redraft = (l: Lead) =>
    act(`d${l.id}`, async () => {
      const r = await api('', { action: 'outreach_redraft', id: l.id });
      setDrafts((d) => ({ ...d, [l.id]: String(r.draft) }));
    });

  return (
    <Card title="Conversations to join">
      <p className="text-sm text-slate-400">
        Recent Cardano Forum and r/cardano posts where ADApolis would genuinely help the person asking, each with a drafted reply. Nothing is posted for you:
        edit the draft, copy it, post it yourself, then mark it replied.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {(['new', 'replied', 'dismissed'] as const).map((s) => (
          <button key={s} onClick={() => setTab(s)} aria-pressed={tab === s} className={`${btn} ${tab === s ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200'}`}>
            {s === 'new' ? 'To review' : s === 'replied' ? 'Replied' : 'Dismissed'} ({counts[s] ?? 0})
          </button>
        ))}
        <button onClick={() => void scan()} disabled={busy !== null} className={`${btn} ml-auto flex items-center gap-2 bg-slate-700 text-white`}>
          {busy === 'scan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {busy === 'scan' ? 'Scanning (about a minute)…' : 'Scan now'}
        </button>
      </div>
      {lastRun && (
        <p className="text-xs text-slate-500">
          Last scan {ago(lastRun.ran_at)}: {lastRun.scanned} posts found, {lastRun.judged} new judged, {lastRun.new_leads} worth answering, ${Number(lastRun.spent_usd).toFixed(4)}.
        </p>
      )}
      {lastRun?.warnings?.map((w) => (
        <p key={w} className="text-xs text-amber-300">⚠ {w}</p>
      ))}
      {msg && <p className={`text-sm ${msg.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>}
      {leads === null && <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
      {leads?.length === 0 && (
        <p className="text-sm text-slate-500">{tab === 'new' ? 'Nothing waiting. Tap "Scan now", or set OUTREACH=on in Railway to scan twice a day.' : 'None yet.'}</p>
      )}
      <ul className="space-y-3">
        {leads?.map((l) => (
          <li key={l.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded px-1.5 py-0.5 font-semibold ${l.source === 'forum' ? 'bg-sky-900 text-sky-200' : 'bg-orange-900 text-orange-200'}`}>{l.source === 'forum' ? 'Cardano Forum' : 'r/cardano'}</span>
              <span className="rounded bg-violet-900/60 px-1.5 py-0.5 text-violet-200">{l.relevance}/10</span>
              {l.feature && l.feature !== 'none' && <span className="text-slate-400">→ {l.feature}</span>}
              <span className="ml-auto text-slate-500">@{l.author} · {ago(l.posted_at)}</span>
            </div>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="block font-semibold text-white hover:text-violet-200">
              {l.title} ↗
            </a>
            <p className="line-clamp-4 text-sm text-slate-300">{l.excerpt}</p>
            {l.reason && <p className="text-xs italic text-slate-400">Why: {l.reason}</p>}
            {tab === 'new' &&
              (textOf(l) ? (
                <textarea className={`${input} text-sm`} rows={Math.min(16, Math.max(4, Math.ceil(textOf(l).length / 42) + textOf(l).split('\n').length))} value={textOf(l)} onChange={(e) => setDrafts((d) => ({ ...d, [l.id]: e.target.value }))} />
              ) : (
                <p className="text-xs text-slate-500">No draft yet.</p>
              ))}
            <div className="flex flex-wrap gap-2">
              {tab === 'new' && textOf(l) && (
                <button onClick={() => void copyAndOpen(l)} className={`${btn} bg-violet-600 text-white`}>Copy reply &amp; open thread</button>
              )}
              {tab === 'new' && (
                <button onClick={() => void redraft(l)} disabled={busy !== null} className={`${btn} bg-slate-800 text-slate-200`}>
                  {busy === `d${l.id}` ? 'Drafting…' : textOf(l) ? 'Redraft' : 'Draft reply'}
                </button>
              )}
              {tab !== 'replied' && (
                <button onClick={() => void setStatus(l, 'replied', 'Marked replied.')} disabled={busy !== null} className={`${btn} bg-emerald-800 text-white`}>Mark replied</button>
              )}
              {tab === 'new' && (
                <button onClick={() => void setStatus(l, 'dismissed', 'Dismissed.')} disabled={busy !== null} className={`${btn} bg-slate-700 text-white`}>Dismiss</button>
              )}
              {tab !== 'new' && (
                <button onClick={() => void setStatus(l, 'new', 'Moved back to review.')} disabled={busy !== null} className={`${btn} bg-slate-800 text-slate-200`}>Back to review</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const input = 'min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500';
const btn = 'min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40';

export function AdminPanel() {
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [teamQ, setTeamQ] = useState('');
  const [teams, setTeams] = useState<Json[]>([]);
  const [leagueQ, setLeagueQ] = useState('');
  const [leagues, setLeagues] = useState<Json[]>([]);
  const [drepId, setDrepId] = useState('');
  const [profile, setProfile] = useState<Json | null | undefined>(undefined);
  const [cardArt, setCardArt] = useState<Json | null>(null);
  const [note, setNote] = useState('');
  const [edit, setEdit] = useState({ image: '', bio: '' });
  const [log, setLog] = useState<Json[]>([]);
  const [reports, setReports] = useState<Json[]>([]);
  const [ann, setAnn] = useState({ audience: 'all' as 'all' | 'players' | 'wallets', wallets: '', title: '', body: '', url: '' });
  const [reach, setReach] = useState<number | null>(null);
  useEffect(() => {
    if (!admin || ann.audience === 'wallets') return setReach(null);
    api(`?view=audience&kind=${ann.audience}`)
      .then((r) => setReach(Number(r.count)))
      .catch(() => setReach(null));
  }, [admin, ann.audience]);
  const annWallets = ann.wallets.split(/[\s,]+/).filter(Boolean);
  const annCount = ann.audience === 'wallets' ? annWallets.length : reach;
  async function sendAnnouncement() {
    if (!window.confirm(`Send "${ann.title}" to ${annCount ?? 'every'} wallet${annCount === 1 ? '' : 's'}? This can't be unsent.`)) return;
    await run(async () => {
      const r = await api('', { action: 'announce', audience: ann.audience, wallets: annWallets, title: ann.title, body: ann.body, url: ann.url });
      const res = r.result as { audience: number; sent: number };
      setAnn((a) => ({ ...a, title: '', body: '', url: '' }));
      return res;
    }, 'Announcement sent. Wallets that switched Announcements off were skipped; see the audit log for the count.');
  }

  const loadMe = useCallback(() => {
    api('?view=me')
      .then((r) => setAdmin(r.admin === true))
      .catch(() => setAdmin(false));
  }, []);
  useEffect(() => {
    loadMe();
    window.addEventListener('adapolis:auth', loadMe);
    return () => window.removeEventListener('adapolis:auth', loadMe);
  }, [loadMe]);
  const loadLog = useCallback(
    () => Promise.all([api('?view=log').then((r) => setLog((r.log as Json[]) ?? [])), api('?view=reports').then((r) => setReports((r.reports as Json[]) ?? [])).catch(() => undefined)]),
    []
  );
  useEffect(() => {
    if (admin) void loadLog();
  }, [admin, loadLog]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setStatus(null);
    try {
      await fn();
      setStatus({ kind: 'ok', text: ok });
      await loadLog();
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  if (admin === null) return <p className="flex items-center gap-2 text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Checking access…</p>;
  if (!admin)
    return (
      <div className="space-y-3">
        <h1 className="text-3xl font-bold">Admin</h1>
        <p className="text-slate-300">Sign in with an admin wallet (listed in the ADMIN_STAKE_ADDRESSES variable in Railway).</p>
        <button onClick={() => openGetStarted('sign')} className={`${btn} bg-violet-600 text-white`}>Connect wallet</button>
      </div>
    );

  const reason = () => window.prompt('Reason (goes in the public audit log):') ?? '';

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <ShieldCheck className="h-8 w-8 text-emerald-400" />
        <div>
          <h1 className="text-3xl font-bold">Admin</h1>
          <p className="text-sm text-slate-400">Every action here is recorded in the public audit log below.</p>
        </div>
      </header>
      {status && <p className={`rounded-lg px-3 py-2 text-sm ${status.kind === 'ok' ? 'bg-emerald-950 text-emerald-200' : 'bg-rose-950 text-rose-200'}`}>{status.text}</p>}

      <RecapCard />

      <OutreachCard />

      <MintCard />

      <Card title="Team names">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => setTeams(((await api(`?view=teams&q=${encodeURIComponent(teamQ)}`)).teams as Json[]) ?? []), `Found teams for “${teamQ}”.`); }}>
          <input className={input} value={teamQ} onChange={(e) => setTeamQ(e.target.value)} placeholder="Search team names" />
          <button className={`${btn} bg-slate-700`} disabled={busy}><Search className="h-4 w-4" /></button>
        </form>
        <ul className="divide-y divide-slate-800 text-sm">
          {teams.map((t) => (
            <li key={String(t.roster_id)} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-semibold">{String(t.team_name)}</span>
              <span className="text-xs text-slate-500">season {String(t.season_number)} · wallet …{String(t.stake_tail)}</span>
              <span className="ml-auto flex gap-2">
                <button className={`${btn} bg-slate-700`} disabled={busy} onClick={() => { const name = window.prompt('New team name (blank resets to the default):', ''); if (name === null) return; void run(() => api('', { action: 'rename_team', roster_id: String(t.roster_id), name: name.trim() || null, reason: reason() }), 'Team renamed.'); }}>Rename</button>
                <button className={`${btn} bg-rose-800`} disabled={busy} onClick={() => void run(() => api('', { action: 'rename_team', roster_id: String(t.roster_id), name: null, reason: reason() }), 'Team name reset.')}>Reset</button>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="League names">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => setLeagues(((await api(`?view=leagues&q=${encodeURIComponent(leagueQ)}`)).leagues as Json[]) ?? []), `Found leagues for “${leagueQ}”.`); }}>
          <input className={input} value={leagueQ} onChange={(e) => setLeagueQ(e.target.value)} placeholder="Search league names" />
          <button className={`${btn} bg-slate-700`} disabled={busy}><Search className="h-4 w-4" /></button>
        </form>
        <ul className="divide-y divide-slate-800 text-sm">
          {leagues.map((l) => (
            <li key={String(l.league_id)} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-semibold">{String(l.name)}</span>
              <span className="text-xs text-slate-500">{String(l.visibility)}</span>
              <button className={`${btn} ml-auto bg-slate-700`} disabled={busy} onClick={() => { const name = window.prompt('New league name (3–40 characters):', 'League'); if (!name) return; void run(() => api('', { action: 'rename_league', league_id: String(l.league_id), name, reason: reason() }), 'League renamed.'); }}>Rename</button>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="DRep profiles">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { const r = await api(`?view=profile&q=${encodeURIComponent(drepId.trim())}`); const p = (r.profile as Json | null) ?? null; setProfile(p); setCardArt((r.card_art as Json | null) ?? null); setEdit({ image: String(p?.image ?? ''), bio: String(p?.bio ?? '') }); setNote(String(p?.moderation_note ?? '')); }, 'Profile loaded.'); }}>
          <input className={input} value={drepId} onChange={(e) => setDrepId(e.target.value)} placeholder="drep1…" />
          <button className={`${btn} bg-slate-700`} disabled={busy}><Search className="h-4 w-4" /></button>
        </form>
        {profile !== undefined && (
          <div className="space-y-3 text-sm">
            <p className="text-slate-300">
              {profile === null ? 'Not claimed, never moderated.' : profile.edited_by_admin ? 'Not claimed; filled in by ADApolis.' : 'Claimed by the DRep (their own words: hide only, never edit).'}{' '}
              <a href={`/dreps/${drepId.trim()}`} target="_blank" className="text-violet-300">Open profile ↗</a>
            </p>
            <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Public moderation note (shown on the profile)" />
            <div className="flex flex-wrap gap-2">
              {(['image', 'bio'] as const).map((f) => {
                const hidden = profile?.[`hide_${f}`] === true;
                return (
                  <button key={f} className={`${btn} ${hidden ? 'bg-emerald-800' : 'bg-rose-800'}`} disabled={busy} onClick={() => void run(async () => { await api('', { action: 'moderate_profile', drep_id: drepId.trim(), [`hide_${f}`]: !hidden, note }); setProfile({ ...(profile ?? {}), [`hide_${f}`]: !hidden }); }, `${f} ${hidden ? 'restored' : 'hidden'}.`)}>
                    {hidden ? `Restore ${f}` : `Hide ${f}`}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2 rounded-xl border border-slate-800 p-3">
              <p className="font-semibold">Card art</p>
              {cardArt ? (
                <>
                  <p className="break-all text-slate-300">
                    Own art attested {String(cardArt.attested_at).slice(0, 10)}: <a href={String(cardArt.image_url)} target="_blank" className="text-violet-300">{String(cardArt.image_url).slice(0, 60)} ↗</a>
                    {cardArt.withdrawn === true && <span className="text-slate-500"> (withdrawn by the DRep)</span>}
                  </p>
                  <button
                    className={`${btn} ${cardArt.removed === true ? 'bg-emerald-800' : 'bg-rose-800'}`}
                    disabled={busy}
                    onClick={() => void run(async () => { await api('', { action: 'moderate_card_art', drep_id: drepId.trim(), removed: cardArt.removed !== true, note }); setCardArt({ ...cardArt, removed: cardArt.removed !== true }); }, cardArt.removed === true ? 'Card art restored.' : 'Card art removed: cards now use generated art.')}
                  >
                    {cardArt.removed === true ? 'Restore their art on cards' : 'Remove their art from cards'}
                  </button>
                  <p className="text-xs text-slate-500">Removing keeps their avatar elsewhere on the site; use the note above for the reason. Logged publicly.</p>
                </>
              ) : (
                <p className="text-slate-400">Generated Tessera art (no attested art of their own).</p>
              )}
            </div>
            {(profile === null || profile.edited_by_admin === true) && (
              <div className="space-y-2 rounded-xl border border-slate-800 p-3">
                <p className="font-semibold">Fill in this unclaimed profile (for testing)</p>
                <input className={input} value={edit.image} onChange={(e) => setEdit({ ...edit, image: e.target.value })} placeholder="Image URL (https:// or ipfs://)" />
                <textarea className={`${input} min-h-[90px]`} value={edit.bio} onChange={(e) => setEdit({ ...edit, bio: e.target.value })} placeholder="Bio" />
                <button className={`${btn} bg-violet-600`} disabled={busy} onClick={() => void run(() => api('', { action: 'edit_unclaimed_profile', drep_id: drepId.trim(), profile: { image: edit.image || null, bio: edit.bio || null, links: null } }), 'Profile saved.')}>Save</button>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title="DRep Overview">
        <p className="text-sm text-slate-400">
          Generate one overview to check quality and cost (uses the DRep ID above). Scheduled generation runs only when DREP_OVERVIEWS=on is set in Railway.
        </p>
        <button className={`${btn} bg-violet-600`} disabled={busy || !drepId.trim()} onClick={() => void run(async () => { const r = await api('', { action: 'generate_overview', drep_id: drepId.trim() }); const res = r.result as Json; setStatus({ kind: 'ok', text: `Overview generated. Cost $${String(res?.spent_usd ?? '?')}.` }); }, 'Overview generated.')}>
          Generate overview for this DRep
        </button>
        <h3 className="pt-2 font-semibold">Open error reports ({reports.length})</h3>
        <ul className="space-y-2 text-sm">
          {reports.map((r) => (
            <li key={String(r.id)} className="rounded-lg bg-slate-950 p-2">
              <a href={`/dreps/${String(r.drep_id)}`} target="_blank" className="text-xs text-violet-300">{String(r.drep_id).slice(0, 24)}… ↗</a>
              {r.reporter_drep ? <span className="ml-2 text-xs text-sky-300">from the DRep</span> : null}
              <p className="mt-1 whitespace-pre-line text-slate-200">{String(r.message)}</p>
              <span className="mt-2 flex gap-2">
                <button className={`${btn} bg-emerald-800`} disabled={busy} onClick={() => void run(() => api('', { action: 'resolve_report', id: Number(r.id), accept: true }), 'Accepted: the overview is rewritten on the next run.')}>Accept (rewrite)</button>
                <button className={`${btn} bg-slate-700`} disabled={busy} onClick={() => void run(() => api('', { action: 'resolve_report', id: Number(r.id), accept: false }), 'Report dismissed.')}>Dismiss</button>
              </span>
            </li>
          ))}
          {reports.length === 0 && <li className="text-slate-500">None open.</li>}
        </ul>
      </Card>

      <Card title="Send an announcement">
        <p className="text-sm text-slate-400">
          Goes to the bell (in-app notifications) of the wallets you pick. Wallets that turned Announcements off are skipped. &ldquo;Everyone&rdquo; means every
          wallet that has used ADApolis: drafted a team, saved quiz answers, joined a league or has notification settings.
        </p>
        <div className="flex flex-wrap gap-2 text-sm">
          {(
            [
              ['all', 'Everyone'],
              ['players', 'This season’s players'],
              ['wallets', 'Specific wallets'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={ann.audience === k} onClick={() => setAnn((a) => ({ ...a, audience: k }))} className={`${btn} ${ann.audience === k ? 'bg-violet-600' : 'bg-slate-800'}`}>
              {label}
            </button>
          ))}
          <span className="self-center text-slate-400">{annCount === null ? '…' : `${annCount} wallet${annCount === 1 ? '' : 's'}`}</span>
        </div>
        {ann.audience === 'wallets' && (
          <textarea className={input} rows={3} placeholder="stake1u… (one per line or comma-separated)" value={ann.wallets} onChange={(e) => setAnn((a) => ({ ...a, wallets: e.target.value }))} />
        )}
        <input className={input} maxLength={200} placeholder="Title (shown in the bell)" value={ann.title} onChange={(e) => setAnn((a) => ({ ...a, title: e.target.value }))} />
        <textarea className={input} rows={4} maxLength={2000} placeholder="Message (optional)" value={ann.body} onChange={(e) => setAnn((a) => ({ ...a, body: e.target.value }))} />
        <input className={input} maxLength={500} placeholder="Link (optional): /cardanathon or https://…" value={ann.url} onChange={(e) => setAnn((a) => ({ ...a, url: e.target.value }))} />
        <button className={`${btn} bg-violet-600`} disabled={busy || ann.title.trim().length < 3 || annCount === 0} onClick={() => void sendAnnouncement()}>
          Send announcement
        </button>
      </Card>

      <Card title="Run jobs">
        <div className="flex flex-wrap gap-2">
          <button className={`${btn} bg-slate-700`} disabled={busy} onClick={() => void run(() => api('', { action: 'run_job', job: 'votes' }), 'Hourly vote sync finished.')}>Sync new votes now</button>
          <button className={`${btn} bg-slate-700`} disabled={busy} onClick={() => void run(() => api('', { action: 'run_job', job: 'full' }), 'Full sync started (runs in the background; see /api/cron).')}>Run full sync</button>
          <button className={`${btn} bg-slate-700`} disabled={busy} onClick={() => void run(() => api('', { action: 'test_notification' }), 'Test notification sent: check the bell.')}>Send me a test notification</button>
          <a href="/api/cron" target="_blank" className={`${btn} border border-slate-700`}>Last run status ↗</a>
        </div>
      </Card>

      <Card title="Audit log">
        <ul className="max-h-96 space-y-1 overflow-y-auto text-xs">
          {log.map((a) => (
            <li key={String(a.id)} className="rounded bg-slate-950 px-2 py-1">
              <span className="text-slate-500">{new Date(String(a.created_at)).toLocaleString()}</span> · <span className="font-semibold">{String(a.action)}</span> · {String(a.target).slice(0, 40)} ·{' '}
              <span className="text-slate-400">{JSON.stringify(a.details).slice(0, 160)}</span>
            </li>
          ))}
          {log.length === 0 && <li className="text-slate-500">Nothing yet (or migration 021 hasn’t been run).</li>}
        </ul>
      </Card>
    </div>
  );
}
