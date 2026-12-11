import { describe, expect, it } from 'vitest';
import { filterCandidates, forumCandidates, redditCandidates, type Candidate } from './sources';
import { cleanDraft, parseTriage } from './scan';

// Shapes copied from Discourse's /search.json and Reddit's /search.json.
const forumSearch = {
  posts: [
    { id: 501, username: 'newbie_ada', created_at: '2026-12-10T08:00:00.000Z', blurb: 'How do I pick a DRep? There are hundreds &amp; I can&#39;t tell who actually votes', post_number: 1, topic_id: 77 },
    { id: 502, username: 'orphan', created_at: '2026-12-10T09:00:00.000Z', blurb: 'post whose topic is missing', post_number: 3, topic_id: 999 },
  ],
  topics: [{ id: 77, title: 'Choosing a DRep as a newcomer', slug: 'choosing-a-drep-as-a-newcomer' }],
};

const redditSearch = {
  data: {
    children: [
      { kind: 't3', data: { id: 'abc1', title: 'Which DReps actually vote?', selftext: 'Looking for active DReps to delegate to.', permalink: '/r/cardano/comments/abc1/which_dreps/', author: 'u1', created_utc: 1765353600 } },
      { kind: 't3', data: { id: 'old9', title: 'Locked thread', selftext: '', permalink: '/r/cardano/comments/old9/x/', author: 'u2', created_utc: 1765353600, locked: true } },
    ],
  },
};

describe('sources', () => {
  it('turns forum search results into candidates with a link to the exact post', () => {
    const [c, ...rest] = forumCandidates(forumSearch);
    expect(rest).toHaveLength(0); // the post with no topic is dropped
    expect(c.url).toBe('https://forum.cardano.org/t/choosing-a-drep-as-a-newcomer/77/1');
    expect(c.excerpt).toBe("How do I pick a DRep? There are hundreds & I can't tell who actually votes");
    expect(c.external_id).toBe('501');
  });

  it('turns Reddit results into candidates and skips locked threads', () => {
    const out = redditCandidates(redditSearch);
    expect(out.map((c) => c.external_id)).toEqual(['abc1']);
    expect(out[0].url).toBe('https://www.reddit.com/r/cardano/comments/abc1/which_dreps/');
  });

  it('fails loudly when a source changes shape', () => {
    expect(() => forumCandidates({ posts: 'nope' })).toThrow(/unexpected shape/);
  });

  it('drops seen posts, our own posts, bots, duplicates and anything older than the window', () => {
    const base: Candidate = { source: 'forum', external_id: '1', url: 'u', title: 't', author: 'alice', excerpt: 'e', posted_at: '2026-12-10T00:00:00Z' };
    const out = filterCandidates(
      [
        base,
        { ...base }, // duplicate
        { ...base, external_id: '2', author: 'JasonAwaken' }, // our own account
        { ...base, external_id: '3', posted_at: '2026-11-01T00:00:00Z' }, // too old
        { ...base, external_id: '4' }, // already judged
        { ...base, external_id: '5', author: 'system' }, // forum bot
        { ...base, external_id: '6', posted_at: '2026-12-11T00:00:00Z' },
      ],
      { since: new Date('2026-12-04T00:00:00Z'), selfNames: ['jasonawaken', ' '], seen: new Set(['forum:4']) }
    );
    expect(out.map((c) => c.external_id)).toEqual(['6', '1']); // newest first
  });
});

describe('parseTriage', () => {
  const cands: Candidate[] = ['a', 'b', 'c'].map((id) => ({ source: 'reddit', external_id: id, url: id, title: id, author: id, excerpt: id, posted_at: '2026-12-10T00:00:00Z' }));
  it('keeps valid scores, ignores out-of-range indexes and stores skipped posts as 0 so they are never re-judged', () => {
    const out = parseTriage(
      {
        results: [
          { index: 0, relevance: 9, reason: 'Asks how to choose a DRep', feature: 'DRep Match-maker' },
          { index: 7, relevance: 10, reason: 'bogus', feature: 'none' },
          { index: 1, relevance: 42, reason: 'out of range score', feature: 'none' },
        ],
      },
      cands
    );
    expect(out.map((j) => j.relevance)).toEqual([9, 0, 0]);
    expect(out[0].feature).toBe('DRep Match-maker');
  });
  it('survives a malformed response', () => {
    expect(parseTriage('garbage', cands).every((j) => j.relevance === 0)).toBe(true);
  });
});

describe('cleanDraft', () => {
  it('rewrites subpage links to the home page and keeps only one link', () => {
    const out = cleanDraft('I built ADApolis: try https://www.adapolis.net/match or https://adapolis.net/hall-of-fame.');
    expect(out).toBe('I built ADApolis: try https://www.adapolis.net or ADApolis.');
  });
  it('leaves punctuation after a bare link alone', () => {
    expect(cleanDraft('I built it: https://www.adapolis.net/. Have a look!')).toBe('I built it: https://www.adapolis.net. Have a look!');
  });
  it('adds a disclosure when the draft forgot one', () => {
    expect(cleanDraft('The Match-maker quiz at https://www.adapolis.net helps with this.')).toMatch(/Full disclosure: I built ADApolis\.\)$/);
  });
  it('keeps an existing disclosure and fixes house wording', () => {
    const out = cleanDraft('Full disclosure, it is my project. The fantasy league is free.');
    expect(out).toBe('Full disclosure, it is my project. The league is free.');
  });
});
