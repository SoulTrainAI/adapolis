/**
 * Scores every DRep vote rationale together, because whether text is new
 * depends on what was posted before it. Pure: the run job loads the data.
 *
 * Votes are walked in the order they were cast. A sentence counts unless it
 * was already posted on a different action (by anyone), except that actions
 * submitted in one transaction form a bundle and share one rationale freely,
 * and a document that names the action (its ID or title) counts for it even
 * if the same document covers other actions too.
 */

import {
  actionContext,
  sentenceKey,
  splitSentences,
  cleanText,
  namesAction,
  scoreRationale,
  tokenize,
  type ActionContext,
  type ExtractedRationale,
  type QualityFlag,
  type RationaleStatus,
} from './quality';

export interface CorpusVote {
  drep_id: string;
  proposal_id: string;
  /** Unix seconds; ties are broken by DRep then action, so results never depend on load order. */
  time: number;
  rationale_hash: string;
}

export type CorpusDoc = { status: 'ok'; doc: ExtractedRationale } | { status: 'pending' | 'unreadable' };

export interface CorpusAction {
  proposal_id: string;
  /** Submission transaction: actions submitted together are one bundle. */
  tx_hash: string | null;
  title: string | null;
  abstract: string | null;
  /** All of the action's own text (title, abstract, motivation, rationale), for spotting copies of it. */
  full_text: string;
}

export interface VoteQuality {
  drep_id: string;
  proposal_id: string;
  rationale_hash: string;
  status: RationaleStatus;
  score: number | null;
  words: number;
  raw_words: number;
  flags: QualityFlag[];
}

export function buildActionContexts(actions: CorpusAction[]): Map<string, ActionContext> {
  const df = new Map<string, number>();
  for (const a of actions) {
    for (const t of Array.from(new Set(tokenize(cleanText(`${a.title ?? ''}\n${a.abstract ?? ''}`))))) df.set(t, (df.get(t) ?? 0) + 1);
  }
  return new Map(actions.map((a) => [a.proposal_id, actionContext(a.title, a.abstract, a.full_text, df, actions.length)]));
}

export function scoreCorpus(votes: CorpusVote[], docs: Map<string, CorpusDoc>, actions: CorpusAction[]): VoteQuality[] {
  const contexts = buildActionContexts(actions);
  const bundleOf = new Map(actions.map((a) => [a.proposal_id, a.tx_hash ?? a.proposal_id]));
  const txOf = new Map(actions.map((a) => [a.proposal_id, a.tx_hash]));
  const bundle = (proposalId: string) => bundleOf.get(proposalId) ?? proposalId;

  const textKey = (hash: string): string | null => {
    const d = docs.get(hash);
    return d && d.status === 'ok' ? tokenize(cleanText(d.doc.text)).join(' ') || null : null;
  };
  // Shared: the same text on the same action from more than one DRep (a group rationale).
  const postersByText = new Map<string, Set<string>>();
  for (const v of votes) {
    const k = textKey(v.rationale_hash);
    if (!k) continue;
    const id = `${v.proposal_id}|${k}`;
    const set = postersByText.get(id) ?? new Set<string>();
    set.add(v.drep_id);
    postersByText.set(id, set);
  }

  const ordered = votes
    .slice()
    .sort((a, b) => a.time - b.time || a.drep_id.localeCompare(b.drep_id) || a.proposal_id.localeCompare(b.proposal_id));
  // Sentence key → the bundle it was first posted on.
  const firstBundle = new Map<string, string>();
  const out: VoteQuality[] = [];

  for (const v of ordered) {
    const d = docs.get(v.rationale_hash);
    const base = { drep_id: v.drep_id, proposal_id: v.proposal_id, rationale_hash: v.rationale_hash };
    if (!d || d.status !== 'ok') {
      out.push({ ...base, status: d?.status ?? 'pending', score: null, words: 0, raw_words: 0, flags: [] });
      continue;
    }
    const here = bundle(v.proposal_id);
    const k = textKey(v.rationale_hash);
    const shared = k !== null && (postersByText.get(`${v.proposal_id}|${k}`)?.size ?? 0) > 1;
    const context = contexts.get(v.proposal_id) ?? null;
    // A document covering several actions counts for each action it names.
    const named = namesAction(d.doc.text, v.proposal_id, txOf.get(v.proposal_id) ?? null, context);
    const r = scoreRationale(
      d.doc,
      context,
      (key) => {
        if (named) return false;
        const first = firstBundle.get(key);
        return first !== undefined && first !== here;
      },
      shared
    );
    for (const sentence of splitSentences(cleanText(d.doc.text))) {
      const key = sentenceKey(sentence);
      if (key && !firstBundle.has(key)) firstBundle.set(key, here);
    }
    out.push({ ...base, status: r.band, score: r.score, words: r.words, raw_words: r.raw_words, flags: r.flags });
  }
  return out;
}
