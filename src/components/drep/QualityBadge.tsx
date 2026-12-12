import Link from 'next/link';
import { BAND_CLASSES, BAND_DESCRIPTIONS, BAND_LABELS, FLAG_DESCRIPTIONS, type VoteQualityView } from '@/lib/rationale/bands';

/** Small chip with a rationale's quality band; hover for what it means. */
export function QualityBadge({ quality, className = '' }: { quality: VoteQualityView; className?: string }) {
  const title = [BAND_DESCRIPTIONS[quality.status], ...quality.flags.map((f) => FLAG_DESCRIPTIONS[f])].join(' ');
  return (
    <span title={title} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold ${BAND_CLASSES[quality.status]} ${className}`}>
      {BAND_LABELS[quality.status]}
    </span>
  );
}

/**
 * The assessment shown with a rationale: its band and why. The exact score and
 * word counts stay off the page so the rules can't be tuned against vote by vote.
 */
export function QualityAssessment({ quality }: { quality: VoteQualityView }) {
  return (
    <div className="space-y-1 rounded-lg border border-slate-700/70 bg-slate-950/40 px-3 py-2 text-xs text-slate-300">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-200">Rationale quality</span>
        <QualityBadge quality={quality} />
      </p>
      <p className="text-slate-400">{BAND_DESCRIPTIONS[quality.status]}</p>
      {quality.flags.map((f) => (
        <p key={f} className="text-slate-400">
          {FLAG_DESCRIPTIONS[f]}
        </p>
      ))}
      <p className="text-slate-500">
        Scored by published rules, not AI, and never by which way they voted.{' '}
        <Link href="/methodology#rationale-quality" className="text-violet-300 hover:text-violet-200">
          How it works
        </Link>
      </p>
    </div>
  );
}
