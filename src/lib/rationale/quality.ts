/**
 * Rationale quality: how well a vote is explained, scored with plain rules
 * (no AI), so anyone can check a score by hand.
 *
 * It never judges the opinion, only whether the vote was explained. Yes, No
 * and Abstain rationales are scored identically (Cardinal Rule).
 *
 *   Score (0–100) = 50 × Substance + 35 × Specificity + 15 × Structure × Substance
 *
 * Substance: words of argument, log-scaled from 4 words (0) to 150 (full).
 *   Not counted: links, action IDs, sentences repeated inside the document,
 *   text copied from the proposal, and text already posted on a different
 *   action (by this DRep or anyone). The same text on the same action, e.g. a
 *   group's co-signed rationale, counts in full for everyone who posts it
 *   (Jason, 2026-12-12), and so does one rationale covering a bundle of actions
 *   submitted together in one transaction.
 * Specificity: is it about this action? Distinctive words from the action's
 *   title and abstract, amounts, Constitution references, sources.
 * Structure: CIP-136 sections (summary + rationale, counterarguments,
 *   precedent or conclusion). Weighted by Substance, so headings on an empty
 *   document earn nothing.
 *
 * Bands: Token < 25 ≤ Brief < 50 ≤ Substantive < 75 ≤ Detailed.
 */

import type { QualityFlag, RationaleBand } from './bands';

export type { QualityFlag, RationaleBand, RationaleStatus } from './bands';

export const BAND_FLOORS = { brief: 25, substantive: 50, detailed: 75 } as const;

/** Words of argument for full Substance marks, and the length below which a rationale earns none. */
export const FULL_WORDS = 150;
export const MIN_WORDS = 4;
/** A Chinese or Japanese word-segment carries less than an English word; scaled so the same argument counts about the same. */
const CJK_WORD_WEIGHT = 0.6;
/** Sentences shorter than this aren't checked for reuse, so common short phrases ("I support this.") never collide. */
const REUSE_MIN_TOKENS = 5;
/** Runs of this many words shared with the proposal's own text are treated as copied from it. */
const PROPOSAL_NGRAM = 6;

export function bandFor(score: number): RationaleBand {
  if (score >= BAND_FLOORS.detailed) return 'detailed';
  if (score >= BAND_FLOORS.substantive) return 'substantive';
  if (score >= BAND_FLOORS.brief) return 'brief';
  return 'token';
}

const SECTION_FIELDS = ['summary', 'rationaleStatement', 'precedentDiscussion', 'counterargumentDiscussion', 'conclusion', 'comment', 'rationale'] as const;

export interface ExtractedRationale {
  /** The argument text, sections joined in order. */
  text: string;
  /** CIP-100/136 body sections that had text. */
  sections: string[];
  /** Sources listed in the CIP-100 references array. */
  references: number;
}

function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (v && typeof v === 'object' && typeof (v as Record<string, unknown>)['@value'] === 'string') {
    return ((v as Record<string, string>)['@value']).trim() || null;
  }
  return null;
}

/** The argument text of a rationale document: CIP-100/136 JSON-LD, or a plain-text document. */
export function extractRationale(doc: unknown, plainText: string | null = null): ExtractedRationale {
  if (doc === null || typeof doc !== 'object') return { text: plainText?.trim() ?? '', sections: [], references: 0 };
  const body = ((doc as { body?: unknown }).body ?? {}) as Record<string, unknown>;
  const parts: string[] = [];
  const sections: string[] = [];
  for (const field of SECTION_FIELDS) {
    const t = str(body[field]);
    if (t) {
      parts.push(t);
      sections.push(field);
    }
  }
  const references = Array.isArray(body.references) ? body.references.length : 0;
  return { text: parts.join('\n\n'), sections, references };
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
// Built with RegExp so the 'u' flag compiles under the project's default TypeScript target.
const CJK = new RegExp('[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}]', 'u');

/** Removes what isn't argument: links (keeping their text), raw URLs, action IDs and markdown markers. */
export function cleanText(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, ' ')
    .replace(/\b(?:https?|ipfs):\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    .replace(/\b(?:gov_action|drep|stake|addr)1[0-9a-z]{20,}\b/gi, ' ')
    .replace(/\b[0-9a-f]{40,}\b/gi, ' ')
    .replace(/[*_`#>|~]+/g, ' ');
}

export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const s of Array.from(segmenter.segment(text))) if (s.isWordLike) out.push(s.segment.toLowerCase());
  return out;
}

export function wordWeight(tokens: string[]): number {
  let w = 0;
  for (const t of tokens) w += CJK.test(t) ? CJK_WORD_WEIGHT : 1;
  return w;
}

/** Sentences (and list items/lines), so a footer or template paragraph can be recognized wherever it appears. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?。！？])\s+|\n+|(?<=[。！？])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** A sentence's identity for reuse checks: its words, lowercased, without punctuation or spacing. */
export function sentenceKey(sentence: string): string | null {
  const tokens = tokenize(sentence);
  return tokens.length >= REUSE_MIN_TOKENS ? tokens.join(' ') : null;
}

function ngrams(tokens: string[], n: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + n <= tokens.length; i++) out.add(tokens.slice(i, i + n).join(' '));
  return out;
}

/** What the scorer needs to know about an action. */
export interface ActionContext {
  /** Distinctive words from the action's title and abstract (see distinctiveTerms). */
  terms: Set<string>;
  /** Distinctive words from the title alone, to tell whether a document covering several actions names this one. */
  titleTerms: Set<string>;
  /** Word runs from the action's own text, to recognize text copied from it. */
  proposalNgrams: Set<string>;
}

const STOPWORDS = new Set(
  (
    'about above after again against also among because been before being below between both cannot could does doing down during each ' +
    'from further have having here into itself just more most must other over same should some such than that their theirs them themselves ' +
    'then there these they this those through under until very were what when where which while whom will with within without would your ' +
    'yours ourselves shall upon only into onto per via its it’s also well like make made many much need needs used using uses'
  ).split(' ')
);

/** Words every governance action shares, which say nothing about this one. */
const GOVERNANCE_WORDS = new Set(
  (
    'cardano proposal proposals project projects action actions governance treasury withdrawal withdrawals community ecosystem ' +
    'drep dreps vote votes voting voted support funding fund funds budget team year years year’s plan plans development network ' +
    'blockchain intersect delivery deliver deliverables milestone milestones request requested requesting amount ada'
  ).split(' ')
);

/**
 * Words that identify an action: words of 4+ letters (2+ for Chinese/Japanese)
 * from its title and abstract that aren't common English or governance words
 * and appear in at most `maxShare` of all actions.
 */
export function distinctiveTerms(actionText: string, docFrequency: Map<string, number>, totalActions: number, maxShare = 0.1): Set<string> {
  const out = new Set<string>();
  for (const t of tokenize(cleanText(actionText))) {
    const long = CJK.test(t) ? t.length >= 2 : t.length >= 4 && !/^\d+$/.test(t);
    if (!long || STOPWORDS.has(t) || GOVERNANCE_WORDS.has(t)) continue;
    if ((docFrequency.get(t) ?? 0) > Math.max(1, totalActions * maxShare)) continue;
    out.add(t);
  }
  return out;
}

export function actionContext(title: string | null, abstract: string | null, fullText: string, docFrequency: Map<string, number>, totalActions: number): ActionContext {
  return {
    terms: distinctiveTerms(`${title ?? ''}\n${abstract ?? ''}`, docFrequency, totalActions),
    titleTerms: distinctiveTerms(title ?? '', docFrequency, totalActions),
    proposalNgrams: ngrams(tokenize(cleanText(fullText)), PROPOSAL_NGRAM),
  };
}

const AMOUNT = /₳\s?\d|\$\s?\d|\d[\d,.]*\s?(?:k|m|mm|bn|million|billion|thousand|%|ada|₳|usd|usdm|eur)\b|\d[\d,.]*\s?%|\d[\d,.]*\s?(?:万|億|円)/i;
const CONSTITUTION = /constitution|constitucion|constitución|constituição|constitutional|guardrail|\barticle\s+[ivx\d]+|\bsection\s+\d|\b[A-Z]{2,}-\d{2}[a-z]?\b|憲法|ガードレール/i;

export interface QualityResult {
  score: number;
  band: RationaleBand;
  /** Words of argument that counted (after removing repeats, copies and links). */
  words: number;
  /** Words before anything was removed, for display ("120 words, 40 counted"). */
  raw_words: number;
  substance: number;
  specificity: number;
  structure: number;
  flags: QualityFlag[];
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Whether a document names this action: its ID, its submission transaction, or
 * (for titles with two or more distinctive words) at least two of them. A
 * document covering several actions that names each one counts for each.
 */
export function namesAction(rawText: string, proposalId: string, txHash: string | null, action: ActionContext | null): boolean {
  const lower = rawText.toLowerCase();
  // IDs and hashes are long; the length guard keeps a short test or legacy ID from matching ordinary text.
  if (proposalId.length >= 16 && lower.includes(proposalId.toLowerCase())) return true;
  if (txHash && txHash.length >= 16 && lower.includes(txHash.toLowerCase())) return true;
  if (!action || action.titleTerms.size < 2) return false;
  const words = new Set(tokenize(cleanText(rawText)));
  let hits = 0;
  for (const t of Array.from(action.titleTerms)) if (words.has(t)) hits++;
  return hits >= 2;
}

/**
 * Scores one rationale. `alreadyPosted` holds sentence keys posted earlier on
 * other actions (outside this one's bundle); those sentences don't count again.
 */
export function scoreRationale(
  doc: ExtractedRationale,
  action: ActionContext | null,
  alreadyPosted: (key: string) => boolean = () => false,
  shared = false
): QualityResult {
  const raw = doc.text;
  const cleaned = cleanText(raw);
  const rawTokens = tokenize(cleaned);
  const rawWords = wordWeight(rawTokens);

  // Each sentence counts once per document and only if it wasn't already posted on another action.
  const seen = new Set<string>();
  const kept: string[] = [];
  let repeatedWords = 0;
  for (const sentence of splitSentences(cleaned)) {
    const tokens = tokenize(sentence);
    if (tokens.length === 0) continue;
    const key = tokens.join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    const reuseKey = tokens.length >= REUSE_MIN_TOKENS ? key : null;
    if (reuseKey && alreadyPosted(reuseKey)) {
      repeatedWords += wordWeight(tokens);
      continue;
    }
    kept.push(...tokens);
  }

  // Drop word runs copied from the proposal's own text.
  let copied = 0;
  let counted = kept;
  if (action && action.proposalNgrams.size > 0 && kept.length >= PROPOSAL_NGRAM) {
    const mark = new Array<boolean>(kept.length).fill(false);
    for (let i = 0; i + PROPOSAL_NGRAM <= kept.length; i++) {
      if (action.proposalNgrams.has(kept.slice(i, i + PROPOSAL_NGRAM).join(' '))) {
        for (let j = i; j < i + PROPOSAL_NGRAM; j++) mark[j] = true;
      }
    }
    counted = kept.filter((_, i) => !mark[i]);
    copied = wordWeight(kept.filter((_, i) => mark[i]));
  }

  // Padding with the same few words over and over doesn't add argument.
  const distinct = new Set(counted).size;
  const words = Math.min(wordWeight(counted), distinct * 3);
  const substance = words <= MIN_WORDS ? 0 : Math.min(1, Math.log(words / MIN_WORDS) / Math.log(FULL_WORDS / MIN_WORDS));

  let specificity = 0;
  if (action && action.terms.size > 0) {
    let hits = 0;
    for (const t of Array.from(new Set(counted))) if (action.terms.has(t)) hits++;
    specificity += hits >= 3 ? 0.5 : hits === 2 ? 0.4 : hits === 1 ? 0.25 : 0;
  }
  // Amounts and Constitution references are read from the original text (the cleaner strips symbols they use).
  if (AMOUNT.test(raw)) specificity += 0.15;
  if (CONSTITUTION.test(raw)) specificity += 0.2;
  if (doc.references > 0 || /\b(?:https?|ipfs):\/\//i.test(raw)) specificity += 0.15;
  // Specific details only count alongside some argument: a bare link or number isn't an explanation.
  specificity = Math.min(1, specificity) * Math.min(1, substance * 3);

  const s = new Set(doc.sections);
  let structure = 0;
  if (s.has('summary') && (s.has('rationaleStatement') || s.has('comment') || s.has('rationale'))) structure += 0.5;
  if (s.has('counterargumentDiscussion')) structure += 0.3;
  if (s.has('precedentDiscussion') || s.has('conclusion')) structure += 0.2;

  const score = Math.round(50 * substance + 35 * specificity + 15 * Math.min(1, structure) * substance);

  const flags: QualityFlag[] = [];
  if (rawWords > 0 && repeatedWords / rawWords >= 0.6) flags.push('repeat');
  if (rawWords > 0 && copied / rawWords >= 0.5) flags.push('copies_proposal');
  if (rawWords < MIN_WORDS * 2 && /\b(?:https?|ipfs):\/\//i.test(raw)) flags.push('link_only');
  if (shared) flags.push('shared');

  return {
    score,
    band: bandFor(score),
    words: Math.round(words),
    raw_words: Math.round(rawWords),
    substance: round3(substance),
    specificity: round3(specificity),
    structure: round3(Math.min(1, structure)),
    flags,
  };
}
