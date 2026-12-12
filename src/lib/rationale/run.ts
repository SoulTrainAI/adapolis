/**
 * Keeps rationale quality up to date: reads any rationale documents not seen
 * before, then rescores every vote (src/lib/rationale/corpus.ts). No AI: the
 * whole run is Koios reads, a few direct anchor fetches and arithmetic.
 *
 * Runs after each vote sync (hourly and 6-hourly). Most runs read nothing new
 * from Koios; a first run reads every document in about a dozen requests.
 */

import { z } from 'zod';
import { koiosFetch } from '@/lib/koios/client';
import { loadAll } from '@/lib/scoring/govscore-v1';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { fetchAnchor } from './anchor';
import { extractRationale, type RationaleStatus } from './quality';
import { scoreCorpus, type CorpusAction, type CorpusDoc } from './corpus';
import { rememberRationaleQuality } from './scores';

const KOIOS_PAGE = 1000;
/** Hashes per Koios request when fetching only a few documents (keeps the URL short). */
const HASH_BATCH = 40;
/** More missing documents than this and one pass over every rationale is fewer requests. */
const FULL_PASS_ABOVE = 400;
/**
 * Unread documents re-asked from Koios per run, oldest check first. Koios's
 * copy of a document comes and goes between calls, so an unread document is
 * asked about again in rotation rather than given up on.
 */
const KOIOS_RETRIES = 400;
/** Anchors fetched directly per run (Koios couldn't read them), so a run stays short. */
const MAX_ANCHOR_FETCHES = 30;
/** After this many failed reads a document is marked unreadable. */
const MAX_ATTEMPTS = 5;
const MAX_TEXT = 100_000;
const DB_CHUNK = 500;

const KoiosDocSchema = z.object({
  meta_hash: z.string(),
  meta_url: z.string().nullable(),
  meta_json: z.unknown().nullable(),
});
type KoiosDoc = z.infer<typeof KoiosDocSchema>;

interface DocRow {
  rationale_hash: string;
  url: string | null;
  status: 'ok' | 'pending' | 'unreadable';
  last_error?: string | null;
  body_text: string | null;
  sections: string[] | null;
  reference_count: number | null;
  attempts: number;
  last_attempt_at: string | null;
}

export function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? '')));
}

const MIGRATION_HINT = 'Apply supabase/migrations/033_rationale_quality.sql in the Supabase SQL editor.';

function docRowFromJson(hash: string, url: string | null, json: unknown, source: 'koios' | 'anchor'): Omit<DocRow, 'last_attempt_at' | 'attempts'> & { source: string; fetched_at: string } {
  const e = extractRationale(json);
  return {
    rationale_hash: hash,
    url,
    status: 'ok',
    body_text: e.text.slice(0, MAX_TEXT),
    sections: e.sections,
    reference_count: e.references,
    source,
    fetched_at: new Date().toISOString(),
  };
}

async function koiosDocs(path: string): Promise<KoiosDoc[]> {
  const raw = await koiosFetch<unknown>(path, { method: 'GET' });
  const parsed = z.array(KoiosDocSchema).safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Koios /vote_list returned an unexpected shape for rationale documents: ${parsed.error.message}. Check https://api.koios.rest/#/Governance/vote_list for schema changes.`);
  }
  return parsed.data;
}

/** Documents for the given hashes from Koios (it has most; null meta_json means it couldn't read that one). */
async function fetchFromKoios(hashes: string[]): Promise<Map<string, KoiosDoc>> {
  const found = new Map<string, KoiosDoc>();
  const keep = (rows: KoiosDoc[]) => {
    for (const r of rows) {
      const prev = found.get(r.meta_hash);
      if (!prev || (prev.meta_json === null && r.meta_json !== null)) found.set(r.meta_hash, r);
    }
  };
  if (hashes.length > FULL_PASS_ABOVE) {
    const wanted = new Set(hashes);
    for (let offset = 0; ; offset += KOIOS_PAGE) {
      const rows = await koiosDocs(
        // voter_id is in the order because one transaction can carry several DReps' votes: without it, ties make offset pages skip rows.
        `/vote_list?voter_role=eq.DRep&meta_hash=not.is.null&select=meta_hash,meta_url,meta_json,block_time,vote_tx_hash,proposal_id,voter_id&order=block_time.asc,vote_tx_hash.asc,proposal_id.asc,voter_id.asc&offset=${offset}&limit=${KOIOS_PAGE}`
      );
      keep(rows.filter((r) => wanted.has(r.meta_hash)));
      if (rows.length < KOIOS_PAGE) break;
    }
    return found;
  }
  for (let i = 0; i < hashes.length; i += HASH_BATCH) {
    const batch = hashes.slice(i, i + HASH_BATCH).filter((h) => /^[0-9a-f]{64}$/i.test(h));
    if (batch.length === 0) continue;
    keep(await koiosDocs(`/vote_list?voter_role=eq.DRep&meta_hash=in.(${batch.join(',')})&select=meta_hash,meta_url,meta_json`));
  }
  return found;
}

async function saveDocs(rows: Array<Record<string, unknown>>): Promise<void> {
  for (let i = 0; i < rows.length; i += DB_CHUNK) {
    const { error } = await supabaseAdmin.from('rationale_documents').upsert(rows.slice(i, i + DB_CHUNK), { onConflict: 'rationale_hash' });
    if (error) throw new Error(`Failed to save rationale documents: ${error.message}. ${isMissingTable(error) ? MIGRATION_HINT : 'Re-running is safe (idempotent upsert).'}`);
  }
}

/** Hours to wait before retrying a document that failed `attempts` times: 1, 4, 9, 16… */
/**
 * Document text kept in memory between runs: documents never change once their
 * hash is on-chain, so after the first run each hourly run reads only new text
 * from the database (keeps Supabase egress small). Railway runs one long-lived replica.
 */
const textCache = new Map<string, { body_text: string; sections: string[]; reference_count: number }>();
/** Scores last written, so unchanged rows aren't rewritten every hour. */
const written = new Map<string, string>();

async function loadDocs(): Promise<DocRow[]> {
  const meta = await loadAll<Omit<DocRow, 'body_text' | 'sections' | 'reference_count'>>(
    'rationale_documents',
    'rationale_hash, status, url, attempts, last_attempt_at, last_error'
  ).catch((e: unknown) => {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(/does not exist|schema cache|42P01|PGRST205/i.test(message) ? `rationale_documents table is missing. ${MIGRATION_HINT}` : message);
  });
  const need = meta.filter((m) => m.status === 'ok' && !textCache.has(m.rationale_hash)).map((m) => m.rationale_hash);
  const keep = (rows: Array<{ rationale_hash: string; body_text: string | null; sections: string[] | null; reference_count: number | null }>) => {
    for (const r of rows) textCache.set(r.rationale_hash, { body_text: r.body_text ?? '', sections: r.sections ?? [], reference_count: r.reference_count ?? 0 });
  };
  if (need.length > 2000) {
    keep(await loadAll('rationale_documents', 'rationale_hash, body_text, sections, reference_count'));
  } else {
    for (let i = 0; i < need.length; i += 100) {
      const { data, error } = await supabaseAdmin
        .from('rationale_documents')
        .select('rationale_hash, body_text, sections, reference_count')
        .in('rationale_hash', need.slice(i, i + 100));
      if (error) throw new Error(`Failed to read rationale text: ${error.message}. Check Supabase status; re-running is safe.`);
      keep((data ?? []) as Parameters<typeof keep>[0]);
    }
  }
  return meta.map((m) => {
    const t = textCache.get(m.rationale_hash);
    return { ...m, body_text: t?.body_text ?? null, sections: t?.sections ?? [], reference_count: t?.reference_count ?? 0 };
  });
}

/** A different slice of `items` each hour, so every one is re-checked within a few hours without storing any state. */
export function rotation<T>(items: T[], size: number, hour = Math.floor(Date.now() / 3_600_000)): T[] {
  if (items.length <= size) return items;
  const start = (hour * size) % items.length;
  return [...items.slice(start), ...items.slice(0, start)].slice(0, size);
}

const retryDue = (row: DocRow) => !row.last_attempt_at || Date.now() - new Date(row.last_attempt_at).getTime() >= row.attempts * row.attempts * 3_600_000;

export interface RationaleRunResult {
  votes_with_rationale: number;
  rows_written: number;
  documents_read: number;
  anchors_fetched: number;
  marked_unreadable: number;
  scored: Record<RationaleStatus, number>;
  ms: number;
}

let inflight: Promise<RationaleRunResult> | null = null;

/** One run at a time: the hourly and 6-hourly jobs share a run if they overlap. */
export function refreshRationaleQuality(): Promise<RationaleRunResult> {
  inflight ??= runOnce().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function runOnce(): Promise<RationaleRunResult> {
  const started = Date.now();
  const [voteRows, docRows, proposalRows] = await Promise.all([
    loadAll<{ drep_id: string; proposal_id: string; block_time: string; rationale_url: string | null; rationale_hash: string | null }>(
      'votes',
      'drep_id, proposal_id, block_time, rationale_url, rationale_hash'
    ),
    loadDocs(),
    loadAll<{ proposal_id: string; tx_hash: string | null; title: string | null; abstract: string | null; metadata: unknown }>(
      'proposals',
      'proposal_id, tx_hash, title, abstract, metadata'
    ),
  ]);

  const votes = voteRows.filter((v): v is typeof v & { rationale_hash: string } => Boolean(v.rationale_hash));
  const urlOf = new Map(votes.map((v) => [v.rationale_hash.toLowerCase(), v.rationale_url]));
  const docs = new Map(docRows.map((d) => [d.rationale_hash, d]));

  // 1. New documents: ask Koios first.
  const missing = Array.from(urlOf.keys()).filter((h) => !docs.has(h));
  // Unread documents (and unreachable ones, but never hash mismatches) are re-asked from Koios in rotation.
  const retryKoios = rotation(
    docRows
      .filter((d) => d.status === 'pending' || (d.status === 'unreadable' && d.last_error === 'unreachable'))
      .map((d) => d.rationale_hash)
      .sort(),
    KOIOS_RETRIES
  );
  const fromKoios = await fetchFromKoios([...missing, ...retryKoios]);
  const now = new Date().toISOString();
  const newRows: Array<Record<string, unknown>> = [];
  let read = 0;
  for (const hash of [...missing, ...retryKoios]) {
    const k = fromKoios.get(hash);
    if (k?.meta_json) {
      const row = docRowFromJson(hash, k.meta_url ?? urlOf.get(hash) ?? null, k.meta_json, 'koios');
      newRows.push({ ...row, attempts: docs.get(hash)?.attempts ?? 0, last_attempt_at: now });
      docs.set(hash, { ...row, status: 'ok', attempts: docs.get(hash)?.attempts ?? 0, last_attempt_at: now });
      textCache.set(hash, { body_text: row.body_text ?? '', sections: row.sections ?? [], reference_count: row.reference_count ?? 0 });
      read++;
    } else if (!docs.has(hash)) {
      const row: DocRow = { rationale_hash: hash, url: k?.meta_url ?? urlOf.get(hash) ?? null, status: 'pending', body_text: null, sections: [], reference_count: 0, attempts: 0, last_attempt_at: null };
      newRows.push({ ...row });
      docs.set(hash, row);
    }
  }
  await saveDocs(newRows);

  // 2. Documents Koios couldn't read: fetch the anchor ourselves, keep it only if the on-chain hash matches.
  const due = Array.from(docs.values())
    .filter((d) => d.status === 'pending' && d.url && retryDue(d))
    .slice(0, MAX_ANCHOR_FETCHES);
  let fetched = 0;
  let unreadable = 0;
  const anchorRows: Array<Record<string, unknown>> = [];
  for (const d of due) {
    const got = await fetchAnchor(d.url!, d.rationale_hash);
    const attempts = d.attempts + 1;
    if (got && got.hashMatches === true) {
      const row = got.json !== null ? docRowFromJson(d.rationale_hash, d.url, got.json, 'anchor') : { ...docRowFromJson(d.rationale_hash, d.url, null, 'anchor'), body_text: got.text.trim().slice(0, MAX_TEXT) };
      anchorRows.push({ ...row, attempts, last_attempt_at: now, last_error: null });
      docs.set(d.rationale_hash, { ...d, ...row, status: 'ok', attempts, last_attempt_at: now });
      textCache.set(d.rationale_hash, { body_text: row.body_text ?? '', sections: row.sections ?? [], reference_count: row.reference_count ?? 0 });
      fetched++;
      continue;
    }
    // A document that doesn't match its on-chain hash was changed after the vote: never scored.
    const mismatch = got !== null && got.hashMatches === false;
    const status = mismatch || attempts >= MAX_ATTEMPTS ? 'unreadable' : 'pending';
    if (status === 'unreadable') unreadable++;
    anchorRows.push({ rationale_hash: d.rationale_hash, url: d.url, status, attempts, last_attempt_at: now, last_error: mismatch ? 'hash mismatch: the document no longer matches the hash recorded with the vote' : 'unreachable' });
    docs.set(d.rationale_hash, { ...d, status, attempts, last_attempt_at: now });
  }
  await saveDocs(anchorRows);

  // 3. Score every vote's current rationale.
  const corpusDocs = new Map<string, CorpusDoc>();
  for (const d of Array.from(docs.values())) {
    corpusDocs.set(
      d.rationale_hash,
      d.status === 'ok' ? { status: 'ok', doc: { text: d.body_text ?? '', sections: d.sections ?? [], references: d.reference_count ?? 0 } } : { status: d.status }
    );
  }
  const actions: CorpusAction[] = proposalRows.map((p) => {
    const body = ((p.metadata && typeof p.metadata === 'object' ? (p.metadata as { body?: unknown }).body : null) ?? {}) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === 'string' ? v : '');
    return {
      proposal_id: p.proposal_id,
      tx_hash: p.tx_hash,
      title: p.title,
      abstract: p.abstract,
      full_text: [p.title ?? s(body.title), p.abstract ?? s(body.abstract), s(body.motivation), s(body.rationale)].join('\n'),
    };
  });
  const results = scoreCorpus(
    votes.map((v) => ({ drep_id: v.drep_id, proposal_id: v.proposal_id, time: Math.floor(new Date(v.block_time).getTime() / 1000), rationale_hash: v.rationale_hash.toLowerCase() })),
    corpusDocs,
    actions
  );

  const scoredAt = new Date().toISOString();
  const fingerprint = (q: (typeof results)[number]) => JSON.stringify([q.rationale_hash, q.status, q.score, q.words, q.raw_words, q.flags]);
  const changed = results.filter((q) => written.get(`${q.drep_id}|${q.proposal_id}`) !== fingerprint(q));
  const rows = changed.map((q) => ({ ...q, scored_at: scoredAt }));
  for (let i = 0; i < rows.length; i += DB_CHUNK) {
    const { error } = await supabaseAdmin.from('vote_rationale_quality').upsert(rows.slice(i, i + DB_CHUNK), { onConflict: 'drep_id,proposal_id' });
    if (error) throw new Error(`Failed to save rationale scores: ${error.message}. ${isMissingTable(error) ? MIGRATION_HINT : 'Re-running is safe (idempotent upsert).'}`);
  }
  for (const q of changed) written.set(`${q.drep_id}|${q.proposal_id}`, fingerprint(q));
  rememberRationaleQuality(results);

  const scored = { token: 0, brief: 0, substantive: 0, detailed: 0, pending: 0, unreadable: 0 } as Record<RationaleStatus, number>;
  for (const q of results) scored[q.status]++;
  const result = { votes_with_rationale: votes.length, rows_written: rows.length, documents_read: read, anchors_fetched: fetched, marked_unreadable: unreadable, scored, ms: Date.now() - started };
  console.log(JSON.stringify({ event: 'rationale_quality_refreshed', ...result }));
  return result;
}
