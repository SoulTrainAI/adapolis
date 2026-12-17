import type { BeastId } from '@/lib/govlins/beasts';
import { FOES, type FoeDef, type FoeKind } from '@/lib/govlins/foes';
import { BEAST_ART, GOVLIN_PARTS as P } from './shapes';

type Mood = 'sly' | 'caught' | 'ko';

function bust(costume: FoeDef['costume'], mood: Mood): string {
  if (costume === 'ghost') return P.ears + P.ghost;
  if (costume === 'space') return `${P.spaceBack}<g transform="translate(200 166) scale(.66) translate(-200 -180)">${P.ears}${P[mood]}</g>${P.spaceFront}`;
  return P.ears + P[mood] + (costume === 'cap' ? P.cap : costume === 'pirate' ? P.pirate : '');
}

// A hair's width of stroke in each facet's own colour closes the seams between them.
const FACETS = '[&_path]:[stroke-linejoin:round]';

/** The mascot, head to toe, with a half-eaten vote. */
export function Mascot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 10 400 430" className={`${FACETS} ${className ?? ''}`} role="img" aria-label="A Govlin holding a half-eaten vote" dangerouslySetInnerHTML={{ __html: P.body + bust('cap', 'sly') }} />
  );
}

export function GovlinHead({ kind, mood = 'sly', className }: { kind: FoeKind; mood?: Mood; className?: string }) {
  const f = FOES[kind];
  const space = f.costume === 'space';
  return (
    <svg
      viewBox={space ? '20 -32 360 336' : '0 10 400 296'}
      className={`${FACETS} ${className ?? ''}`}
      style={f.hue ? { filter: `hue-rotate(${f.hue}deg)` } : undefined}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: bust(f.costume, mood) }}
    />
  );
}

export function Beast({ id, className }: { id: BeastId; className?: string }) {
  return <svg viewBox="0 0 120 120" className={`${FACETS} ${className ?? ''}`} aria-hidden dangerouslySetInnerHTML={{ __html: BEAST_ART[id] }} />;
}
