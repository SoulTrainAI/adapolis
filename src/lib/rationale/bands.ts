/**
 * Rationale quality bands for display. Safe for client components (no scoring
 * code). The rules themselves live in quality.ts and on /methodology.
 */

export type RationaleBand = 'token' | 'brief' | 'substantive' | 'detailed';
/** A rationale that couldn't be scored: not read yet (pending) or never readable (unreadable). */
export type RationaleStatus = RationaleBand | 'pending' | 'unreadable';

export type QualityFlag = 'repeat' | 'copies_proposal' | 'link_only' | 'shared';

export interface VoteQualityView {
  status: RationaleStatus;
  score: number | null;
  words: number;
  raw_words: number;
  flags: QualityFlag[];
}

export const BAND_LABELS: Record<RationaleStatus, string> = {
  token: 'Token',
  brief: 'Brief',
  substantive: 'Substantive',
  detailed: 'Detailed',
  pending: 'Checking',
  unreadable: 'Unreadable',
};

export const BAND_DESCRIPTIONS: Record<RationaleStatus, string> = {
  token: 'Says little or nothing about this action (a few words, or text already posted elsewhere).',
  brief: 'A short explanation with some reasoning.',
  substantive: 'A real explanation of this vote, tied to this action.',
  detailed: 'A thorough explanation: specific, well reasoned and well sourced.',
  pending: 'Just posted: ADApolis is still reading it (usually within the hour).',
  unreadable: 'The document couldn’t be read, or no longer matches the fingerprint recorded with the vote.',
};

export const FLAG_DESCRIPTIONS: Record<QualityFlag, string> = {
  repeat: 'Most of this text was already posted on a different action, so it only counted the first time.',
  copies_proposal: 'Most of this text is copied from the proposal itself, which doesn’t count as reasoning.',
  link_only: 'Little more than a link. Only the document anchored to the vote is hash-locked, so only it is scored.',
  shared: 'A group rationale: the same text was posted on this action by other DReps too. It counts in full for each of them.',
};

export const BAND_CLASSES: Record<RationaleStatus, string> = {
  token: 'border border-slate-600 text-slate-400',
  brief: 'bg-sky-900/40 text-sky-200',
  substantive: 'bg-emerald-900/50 text-emerald-200',
  detailed: 'bg-violet-900/60 text-violet-100',
  pending: 'border border-dashed border-slate-600 text-slate-400',
  unreadable: 'border border-amber-700/60 text-amber-300',
};

export const isSubstantive = (s: RationaleStatus | null | undefined) => s === 'substantive' || s === 'detailed';
