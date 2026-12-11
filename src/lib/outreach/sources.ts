/**
 * Where the conversation finder looks: recent Cardano Forum posts and r/cardano
 * posts that mention DReps, delegation or governance votes. Each source turns
 * its results into the same Candidate shape. A source that fails (a rate limit,
 * Reddit refusing a server) becomes a warning; the other source still runs.
 */

import { z } from 'zod';
import { FORUM_BASE, forumJson, postText } from '@/lib/forum/discussions';

export interface Candidate {
  source: 'forum' | 'reddit';
  external_id: string;
  url: string;
  title: string;
  author: string;
  excerpt: string;
  posted_at: string;
}

export const LOOKBACK_DAYS = 7;
const MAX_EXCERPT = 1500;

/** Searches chosen for questions ADApolis answers: picking, comparing and checking DReps, and how votes are going. */
export const FORUM_QUERIES = ['drep', 'delegate', 'delegation vote', 'governance action vote', 'treasury withdrawal vote'];
const REDDIT_QUERY = 'drep OR dreps OR "delegate my vote" OR "governance vote" OR delegation';
const SUBREDDITS = ['cardano'];

export function clip(text: string, max = MAX_EXCERPT): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

// ---------- Cardano Forum (Discourse) ----------

const ForumSearchSchema = z.object({
  posts: z
    .array(
      z.object({
        id: z.number(),
        username: z.string(),
        created_at: z.string(),
        blurb: z.string().optional().default(''),
        post_number: z.number(),
        topic_id: z.number(),
      })
    )
    .optional()
    .default([]),
  topics: z.array(z.object({ id: z.number(), title: z.string(), slug: z.string() })).optional().default([]),
});

export function forumCandidates(raw: unknown): Candidate[] {
  const r = ForumSearchSchema.safeParse(raw);
  if (!r.success) throw new Error(`Cardano Forum search had an unexpected shape: ${r.error.message}. Discourse's JSON API may have changed.`);
  const topics = new Map(r.data.topics.map((t) => [t.id, t]));
  return r.data.posts.flatMap((p) => {
    const topic = topics.get(p.topic_id);
    if (!topic) return [];
    return [
      {
        source: 'forum' as const,
        external_id: String(p.id),
        url: `${FORUM_BASE}/t/${topic.slug}/${topic.id}/${p.post_number}`,
        title: topic.title,
        author: p.username,
        excerpt: clip(postText(p.blurb)),
        posted_at: p.created_at,
      },
    ];
  });
}

const ForumPostSchema = z.object({ cooked: z.string() });

/** Search results carry a short snippet; the drafter needs the whole post to answer it properly. */
export async function forumFullText(postId: string): Promise<string | null> {
  const r = ForumPostSchema.safeParse(await forumJson(`/posts/${postId}.json`));
  return r.success ? clip(postText(r.data.cooked)) : null;
}

async function searchForum(since: Date): Promise<Candidate[]> {
  const after = since.toISOString().slice(0, 10);
  const out: Candidate[] = [];
  for (const q of FORUM_QUERIES) {
    out.push(...forumCandidates(await forumJson(`/search.json?q=${encodeURIComponent(`${q} order:latest after:${after}`)}`)));
  }
  return out;
}

// ---------- Reddit ----------

const RedditSchema = z.object({
  data: z.object({
    children: z.array(
      z.object({
        kind: z.string(),
        data: z.object({
          id: z.string(),
          title: z.string(),
          selftext: z.string().optional().default(''),
          permalink: z.string(),
          author: z.string(),
          created_utc: z.number(),
          locked: z.boolean().optional().default(false),
          archived: z.boolean().optional().default(false),
        }),
      })
    ),
  }),
});

export function redditCandidates(raw: unknown): Candidate[] {
  const r = RedditSchema.safeParse(raw);
  if (!r.success) throw new Error(`Reddit search had an unexpected shape: ${r.error.message}.`);
  return r.data.data.children
    .filter((c) => c.kind === 't3' && !c.data.locked && !c.data.archived)
    .map(({ data: d }) => ({
      source: 'reddit' as const,
      external_id: d.id,
      url: `https://www.reddit.com${d.permalink}`,
      title: d.title,
      author: d.author,
      excerpt: clip(d.selftext || d.title),
      posted_at: new Date(d.created_utc * 1000).toISOString(),
    }));
}

async function searchReddit(): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (const sub of SUBREDDITS) {
    const url = `https://www.reddit.com/r/${sub}/search.json?q=${encodeURIComponent(REDDIT_QUERY)}&restrict_sr=1&sort=new&t=week&limit=50`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'web:net.adapolis.outreach:1.0 (+https://www.adapolis.net)' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new Error(
        res.status === 403 || res.status === 429
          ? `search refused (HTTP ${res.status}). Reddit often blocks requests from cloud servers like Railway; the forum still works.`
          : `r/${sub} search returned HTTP ${res.status}.`
      );
    }
    out.push(...redditCandidates(await res.json()));
  }
  return out;
}

// ---------- combined ----------

/** Newest-first, one entry per post, no posts by our own accounts, nothing older than the lookback window. */
export function filterCandidates(all: Candidate[], opts: { since: Date; selfNames: string[]; seen: Set<string> }): Candidate[] {
  const self = new Set(opts.selfNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const byKey = new Map<string, Candidate>();
  for (const c of all) {
    const key = `${c.source}:${c.external_id}`;
    if (opts.seen.has(key) || byKey.has(key)) continue;
    if (self.has(c.author.toLowerCase()) || ['[deleted]', 'automoderator', 'system', 'discobot'].includes(c.author.toLowerCase())) continue;
    if (!(new Date(c.posted_at).getTime() >= opts.since.getTime())) continue;
    byKey.set(key, c);
  }
  return Array.from(byKey.values()).sort((a, b) => b.posted_at.localeCompare(a.posted_at));
}

export async function gatherCandidates(since: Date): Promise<{ candidates: Candidate[]; warnings: string[] }> {
  const warnings: string[] = [];
  const candidates: Candidate[] = [];
  for (const [name, run] of [
    ['Cardano Forum', () => searchForum(since)],
    ['Reddit', () => searchReddit()],
  ] as const) {
    try {
      candidates.push(...(await run()));
    } catch (e) {
      warnings.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { candidates, warnings };
}
