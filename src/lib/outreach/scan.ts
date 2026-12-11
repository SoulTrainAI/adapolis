/**
 * Conversation finder: finds recent posts where ADApolis would genuinely help
 * the person asking, and drafts a reply for Jason to review and post himself.
 *
 * Two cheap model passes: a batch triage of every new post (relevance 0–10 and
 * why), then a full draft for the few worth answering. Nothing is posted: the
 * admin panel only shows the draft with a link to the thread. Every judged post
 * is stored, so it's never paid for twice.
 */

import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/sync/supabase-admin';
import { DEFAULT_STATEMENTS_MODEL, priceFor } from '@/lib/statements/summarize';
import { SITE_URL } from '@/lib/site/social';
import { forumFullText, filterCandidates, gatherCandidates, LOOKBACK_DAYS, type Candidate } from './sources';

/** Posts scoring this or higher get a drafted reply and show in the admin panel. */
export const LEAD_THRESHOLD = 7;
const MAX_TRIAGE = 40;
const MAX_DRAFTS = 8;
const DEFAULT_INTERVAL_HOURS = 12;

const ADAPOLIS = `ADApolis (${SITE_URL}) is a free, open-source site for Cardano governance, built by Jason (the person you write for):
- Hall of Fame: every DRep's card with their GovScore, which measures participation (how often they vote, whether they publish rationales, consistency). It never rewards voting "the winning side".
- DRep Match-maker: a 3-minute quiz that finds DReps who vote the way you think, from their real on-chain votes.
- Hot Takes: the governance actions being decided now and how DReps are splitting.
- DRep profiles: DReps can claim their card with their DRep key to add their art, bio and links.
- Cardanathon: a free game where you draft a team of DReps for the season and score points from their participation. Only for fun; cards are collectibles, never financial instruments.`;

// ---------- model plumbing ----------

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set. Add it in Railway → adapolis → Variables to use the conversation finder.');
    client = new Anthropic({ apiKey });
  }
  return client;
}
const model = () => process.env.OUTREACH_MODEL?.trim() || DEFAULT_STATEMENTS_MODEL;

let spent = 0;
async function callTool(system: string, user: string, tool: Anthropic.Tool, maxTokens: number): Promise<unknown> {
  const m = model();
  const response = await getClient().messages.create({
    model: m,
    max_tokens: maxTokens,
    system,
    tools: [tool],
    tool_choice: { type: 'tool', name: tool.name },
    messages: [{ role: 'user', content: user }],
  });
  const price = priceFor(m);
  spent += (response.usage.input_tokens * price.input + response.usage.output_tokens * price.output) / 1_000_000;
  return response.content.find((c): c is Anthropic.ToolUseBlock => c.type === 'tool_use')?.input ?? {};
}

// ---------- pass 1: triage ----------

const TRIAGE_SYSTEM = `You help the builder of ADApolis find online conversations where a reply mentioning ADApolis would genuinely help the person posting.

${ADAPOLIS}

Score each post 0-10 for how useful a reply pointing to ADApolis would be TO THAT PERSON:
- 9-10: they directly ask how to choose, find, compare or check a DRep, which DReps are active, or where to see how DReps voted.
- 7-8: they're new to delegating or governance and confused, or debating DRep accountability/participation where the data would help, or they are a DRep looking for visibility.
- 4-6: governance-related, but ADApolis would only be a tangent.
- 0-3: unrelated, price talk, already well answered, a heated argument, an announcement that isn't asking anything, or a place where a link would feel like spam.
Be strict. When unsure, score lower: an unwanted plug hurts ADApolis's reputation in a small community.

Call record_triage once with one entry per post.`;

const TRIAGE_TOOL: Anthropic.Tool = {
  name: 'record_triage',
  description: 'Record a relevance score for every post.',
  input_schema: {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            index: { type: 'integer' },
            relevance: { type: 'integer', minimum: 0, maximum: 10 },
            reason: { type: 'string', description: 'At most 20 words: what they need and how ADApolis fits (or why not).' },
            feature: { type: 'string', enum: ['Hall of Fame', 'DRep Match-maker', 'Hot Takes', 'DRep profiles', 'Cardanathon', 'none'] },
          },
          required: ['index', 'relevance', 'reason', 'feature'],
        },
      },
    },
    required: ['results'],
  },
};

const TriageItem = z.object({
  index: z.number().int(),
  relevance: z.number().int().min(0).max(10),
  reason: z.string().max(400),
  feature: z.string().max(40),
});

export interface Judged extends Candidate {
  relevance: number;
  reason: string;
  feature: string;
}

export function parseTriage(raw: unknown, candidates: Candidate[]): Judged[] {
  const items = z.object({ results: z.array(z.unknown()).default([]) }).safeParse(raw);
  const byIndex = new Map<number, z.infer<typeof TriageItem>>();
  for (const it of items.success ? items.data.results : []) {
    const r = TriageItem.safeParse(it);
    if (r.success && r.data.index >= 0 && r.data.index < candidates.length) byIndex.set(r.data.index, r.data);
  }
  // A post the model skipped is stored as 0 so it isn't re-judged (and re-paid for) every run.
  return candidates.map((c, i) => {
    const t = byIndex.get(i);
    return { ...c, relevance: t?.relevance ?? 0, reason: t?.reason.trim() ?? 'Not scored.', feature: t?.feature ?? 'none' };
  });
}

async function triage(candidates: Candidate[]): Promise<Judged[]> {
  const posts = candidates
    .map((c, i) => `<post index="${i}" source="${c.source}">\n<title>${c.title}</title>\n${c.excerpt}\n</post>`)
    .join('\n\n');
  return parseTriage(await callTool(TRIAGE_SYSTEM, posts, TRIAGE_TOOL, 4000), candidates);
}

// ---------- pass 2: draft ----------

const DRAFT_SYSTEM = `You draft a reply that Jason, the builder of ADApolis, will review, edit and post himself on {SOURCE}.

${ADAPOLIS}

Rules:
- Answer the person's actual question first, helpfully, as if ADApolis didn't exist. Then mention ADApolis only where it helps them.
- Plain, friendly, peer-to-peer. No hype, no marketing words, no hashtags, at most one emoji. 40-120 words.
- Disclose it's his own project in plain words (e.g. "I built ADApolis" or "full disclosure, it's my project").
- Link only ${SITE_URL}, at most once, never a subpage. Name the feature to open from there (e.g. "the DRep Match-maker in the menu").
- Never invent facts: no DRep names, scores, rankings, vote counts or stats.
- Call the game "the game" or "Cardanathon", never "fantasy". Refer to DReps as they/their, never it/its.
- Write in the language of the post.

Call record_draft once.`;

const DRAFT_TOOL: Anthropic.Tool = {
  name: 'record_draft',
  description: 'Record the drafted reply.',
  input_schema: { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] },
};

const DISCLOSURE = /\b(I|I've|I have) (built|made|run|created|developed)\b|\bmy (own )?(project|site)\b|disclosure/i;

/** Keeps a draft inside the house rules even if the model drifts: homepage link only, once, and a disclosure. */
export function cleanDraft(text: string): string {
  let t = text.trim();
  // Any adapolis.net link (with or without a path) becomes the home page; punctuation after it stays.
  t = t.replace(/https?:\/\/(?:www\.)?adapolis\.net(?:\/[^\s)\]]*[^\s)\].,!?;:'"]|\/)?/gi, SITE_URL);
  let seen = false;
  t = t.replace(new RegExp(SITE_URL.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'g'), (m) => (seen ? 'ADApolis' : ((seen = true), m)));
  // House rule: never "fantasy". Dropping the word keeps the sentence intact ("a fantasy league" → "a league").
  t = t.replace(/\bfantasy\s+/gi, '');
  if (!DISCLOSURE.test(t)) t += '\n\n(Full disclosure: I built ADApolis.)';
  return t;
}

async function draft(lead: Judged): Promise<string | null> {
  const full = lead.source === 'forum' ? await forumFullText(lead.external_id).catch(() => null) : null;
  const where = lead.source === 'forum' ? 'the Cardano Forum' : 'Reddit (r/cardano)';
  const raw = await callTool(
    DRAFT_SYSTEM.replace('{SOURCE}', where),
    `Thread title: ${lead.title}\nAuthor: ${lead.author}\nWhy it may fit: ${lead.reason} (${lead.feature})\n\n<post>\n${full ?? lead.excerpt}\n</post>`,
    DRAFT_TOOL,
    700
  );
  const r = z.object({ reply: z.string().min(20).max(2000) }).safeParse(raw);
  return r.success ? cleanDraft(r.data.reply) : null;
}

// ---------- run ----------

export interface ScanResult {
  scanned: number;
  judged: number;
  new_leads: number;
  spent_usd: number;
  warnings: string[];
}

export async function outreachDue(): Promise<boolean> {
  const hours = Number(process.env.OUTREACH_INTERVAL_HOURS) || DEFAULT_INTERVAL_HOURS;
  const { data, error } = await supabaseAdmin.from('outreach_runs').select('ran_at').order('ran_at', { ascending: false }).limit(1);
  if (error) return false;
  const last = data?.[0]?.ran_at as string | undefined;
  // 1h slack so a 12h schedule doesn't slip to 18h on the 6-hourly cron.
  return !last || Date.now() - new Date(last).getTime() >= (hours - 1) * 3_600_000;
}

export async function runOutreachScan(): Promise<ScanResult> {
  spent = 0;
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);
  const { candidates: found, warnings } = await gatherCandidates(since);

  const { data: seenRows, error: seenError } = await supabaseAdmin
    .from('outreach_leads')
    .select('source, external_id')
    .gte('posted_at', since.toISOString());
  if (seenError) throw new Error(`Couldn't read outreach_leads: ${seenError.message}. Run supabase/migrations/032_outreach.sql in the Supabase SQL editor.`);
  const seen = new Set((seenRows ?? []).map((r) => `${r.source}:${r.external_id}`));
  const selfNames = (process.env.OUTREACH_SELF_USERNAMES ?? '').split(',');
  const fresh = filterCandidates(found, { since, selfNames, seen }).slice(0, MAX_TRIAGE);

  const judged = fresh.length ? await triage(fresh) : [];
  const leads = judged.filter((j) => j.relevance >= LEAD_THRESHOLD).sort((a, b) => b.relevance - a.relevance);
  const drafts = new Map<string, string | null>();
  for (const lead of leads.slice(0, MAX_DRAFTS)) {
    try {
      drafts.set(`${lead.source}:${lead.external_id}`, await draft(lead));
    } catch (e) {
      warnings.push(`Draft for "${lead.title}": ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const rows = judged.map((j) => {
    const d = drafts.get(`${j.source}:${j.external_id}`);
    return {
      source: j.source,
      external_id: j.external_id,
      url: j.url,
      title: j.title.slice(0, 300),
      author: j.author.slice(0, 100),
      excerpt: j.excerpt,
      posted_at: j.posted_at,
      relevance: j.relevance,
      reason: j.reason.slice(0, 400),
      feature: j.feature,
      draft: d ?? null,
      // Relevant posts over the draft cap still show up, just without a draft yet.
      status: j.relevance >= LEAD_THRESHOLD ? 'new' : 'skipped',
    };
  });
  if (rows.length) {
    const { error } = await supabaseAdmin.from('outreach_leads').upsert(rows, { onConflict: 'source,external_id', ignoreDuplicates: true });
    if (error) throw new Error(`Couldn't save outreach leads: ${error.message}.`);
  }

  const result: ScanResult = {
    scanned: found.length,
    judged: judged.length,
    new_leads: leads.length,
    spent_usd: Math.round(spent * 10_000) / 10_000,
    warnings,
  };
  await supabaseAdmin.from('outreach_runs').insert({ ...result });
  return result;
}

// ---------- admin panel ----------

export interface Lead {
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
  status: 'new' | 'replied' | 'dismissed' | 'skipped';
  acted_at: string | null;
}

export async function listLeads(status: 'new' | 'replied' | 'dismissed'): Promise<{ leads: Lead[]; last_run: ScanResult & { ran_at: string } | null; counts: Record<string, number> }> {
  const [leads, run, counts] = await Promise.all([
    supabaseAdmin
      .from('outreach_leads')
      .select('id, source, url, title, author, excerpt, posted_at, relevance, reason, feature, draft, status, acted_at')
      .eq('status', status)
      .order(status === 'new' ? 'relevance' : 'acted_at', { ascending: false })
      .order('posted_at', { ascending: false })
      .limit(50),
    supabaseAdmin.from('outreach_runs').select('ran_at, scanned, judged, new_leads, spent_usd, warnings').order('ran_at', { ascending: false }).limit(1),
    Promise.all(
      (['new', 'replied', 'dismissed'] as const).map(async (s) => {
        const { count } = await supabaseAdmin.from('outreach_leads').select('id', { count: 'exact', head: true }).eq('status', s);
        return [s, count ?? 0] as const;
      })
    ),
  ]);
  if (leads.error) throw new Error(`Couldn't read outreach_leads: ${leads.error.message}. Run supabase/migrations/032_outreach.sql in the Supabase SQL editor.`);
  const r = run.data?.[0];
  return {
    leads: (leads.data ?? []) as Lead[],
    last_run: r ? { ...r, spent_usd: Number(r.spent_usd), warnings: (r.warnings as string[]) ?? [] } : null,
    counts: Object.fromEntries(counts),
  };
}

export async function updateLead(id: number, patch: { status?: 'new' | 'replied' | 'dismissed'; draft?: string }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.draft !== undefined) row.draft = patch.draft;
  if (patch.status) {
    row.status = patch.status;
    row.acted_at = patch.status === 'new' ? null : new Date().toISOString();
  }
  const { error } = await supabaseAdmin.from('outreach_leads').update(row).eq('id', id);
  if (error) throw new Error(`Couldn't update lead ${id}: ${error.message}.`);
}

/** Draft (or redraft) one lead on demand, e.g. one that was over the per-run draft cap. */
export async function redraftLead(id: number): Promise<string> {
  spent = 0;
  const { data, error } = await supabaseAdmin
    .from('outreach_leads')
    .select('source, external_id, url, title, author, excerpt, posted_at, relevance, reason, feature')
    .eq('id', id)
    .single();
  if (error || !data) throw new Error(`Lead ${id} not found.`);
  const text = await draft({ ...(data as Judged), reason: data.reason ?? '', feature: data.feature ?? 'none' });
  if (!text) throw new Error('The model returned no usable draft. Try again.');
  await updateLead(id, { draft: text });
  return text;
}
