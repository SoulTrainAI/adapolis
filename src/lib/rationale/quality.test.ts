import { describe, expect, it } from 'vitest';
import { bandFor, extractRationale, scoreRationale, actionContext, type ExtractedRationale } from './quality';
import { scoreCorpus, type CorpusAction, type CorpusDoc, type CorpusVote } from './corpus';

const doc = (text: string, extra: Partial<ExtractedRationale> = {}): ExtractedRationale => ({ text, sections: ['comment'], references: 0, ...extra });

const ARGUMENT =
  'I am voting no. The request of 12M ada for the Aurora credit market layer has no milestone-based release, so the treasury carries all the delivery risk. ' +
  'The budget for the discovery engine is larger than comparable open-source indexers and the team has not shown a working prototype. ' +
  'Article IV of the Constitution asks for regular reporting, and this proposal only commits to a final report. ' +
  'I would support a smaller first tranche tied to a public testnet release, with the rest unlocked once lenders actually integrate it. ' +
  'Until then the opportunity cost against core infrastructure work is too high.';

const df = new Map<string, number>();
const aurora = actionContext(
  'AURORA: Open infrastructure for credit markets',
  'AURORA gives builders a discovery engine and verification framework for lending.',
  'AURORA gives builders a discovery engine and verification framework for lending. Treasury funding will deliver the Metadata Standard and open APIs.',
  df,
  100
);

describe('scoreRationale', () => {
  it('a few words with no argument is Token, at 0', () => {
    const r = scoreRationale(doc('Not going to pass.'), aurora);
    expect(r.band).toBe('token');
    expect(r.score).toBe(0);
  });

  it('a real, specific argument is Substantive or better', () => {
    const r = scoreRationale(doc(ARGUMENT), aurora);
    expect(r.words).toBeGreaterThan(80);
    expect(r.specificity).toBeGreaterThan(0.5);
    expect(['substantive', 'detailed']).toContain(r.band);
  });

  it('the same words without anything tying them to the action score lower', () => {
    const generic = scoreRationale(doc(ARGUMENT), null);
    expect(generic.score).toBeLessThan(scoreRationale(doc(ARGUMENT), aurora).score);
  });

  it('CIP-136 sections add to a real argument but not to an empty one', () => {
    const sections = ['summary', 'rationaleStatement', 'counterargumentDiscussion', 'conclusion'];
    expect(scoreRationale(doc(ARGUMENT, { sections }), aurora).score).toBeGreaterThan(scoreRationale(doc(ARGUMENT), aurora).score);
    expect(scoreRationale(doc('No.', { sections }), aurora).score).toBe(0);
  });

  it('padding with the same words, or the same sentence, does not add length', () => {
    const padded = scoreRationale(doc('Bad idea. '.repeat(200)), aurora);
    expect(padded.band).toBe('token');
    const repeated = scoreRationale(doc(Array(20).fill('This proposal does not deliver enough value for the cost.').join(' ')), aurora);
    expect(repeated.words).toBeLessThan(15);
  });

  it('text copied from the proposal does not count', () => {
    const r = scoreRationale(
      doc('Yes. AURORA gives builders a discovery engine and verification framework for lending. Treasury funding will deliver the Metadata Standard and open APIs.'),
      aurora
    );
    expect(r.words).toBeLessThan(5);
    expect(r.flags).toContain('copies_proposal');
  });

  it('links and action IDs are not words of argument', () => {
    const r = scoreRationale(doc('See https://example.com/my-rationale gov_action1zhuz5djmmmjg8f9s8pe6grfc98xg3szglums8cgm6qwancp4eytqqmpu0pr'), aurora);
    expect(r.words).toBe(1);
    expect(r.flags).toContain('link_only');
  });

  it('counts Chinese and Japanese text roughly like English', () => {
    const ja = scoreRationale(doc('私の投票ポリシーはCARDANO2025ロードマップを実現するべく基盤技術の維持と強化、コア開発と研究を重視しています。この提案は予算が大きすぎます。'), null);
    expect(ja.words).toBeGreaterThan(10);
    expect(ja.words).toBeLessThan(30);
  });

  it('band floors', () => {
    expect([bandFor(0), bandFor(25), bandFor(50), bandFor(75)]).toEqual(['token', 'brief', 'substantive', 'detailed']);
  });
});

describe('extractRationale', () => {
  it('reads CIP-100 comments and CIP-136 sections, with @value strings', () => {
    const e = extractRationale({
      body: { summary: { '@value': 'Short.' }, rationaleStatement: 'Long reasons.', references: [{ uri: 'ipfs://x' }] },
    });
    expect(e.text).toBe('Short.\n\nLong reasons.');
    expect(e.sections).toEqual(['summary', 'rationaleStatement']);
    expect(e.references).toBe(1);
  });

  it('falls back to plain text for documents that are not JSON', () => {
    expect(extractRationale(null, ' plain words ').text).toBe('plain words');
  });
});

describe('scoreCorpus', () => {
  const actions: CorpusAction[] = ['a', 'b', 'c'].map((id) => ({ proposal_id: id, tx_hash: `tx-${id}`, title: null, abstract: null, full_text: '' }));
  const run = (votes: CorpusVote[], texts: Record<string, string>, acts = actions) => {
    const docs = new Map<string, CorpusDoc>(Object.entries(texts).map(([h, t]) => [h, { status: 'ok', doc: doc(t) }]));
    return scoreCorpus(votes, docs, acts);
  };
  const v = (drep_id: string, proposal_id: string, time: number, rationale_hash: string): CorpusVote => ({ drep_id, proposal_id, time, rationale_hash });

  it('the tweet case: one short line reused on three actions earns nothing', () => {
    const r = run([v('d', 'a', 1, 'h1'), v('d', 'b', 2, 'h2'), v('d', 'c', 3, 'h3')], { h1: 'Not going to pass.', h2: 'Not going to pass.', h3: 'Not going to pass.' });
    expect(r.every((q) => q.status === 'token' && q.score === 0)).toBe(true);
  });

  it('a long rationale reused on another action only counts the first time', () => {
    const r = run([v('d', 'a', 1, 'h1'), v('d', 'b', 2, 'h2')], { h1: ARGUMENT, h2: ARGUMENT });
    expect(r[0].score!).toBeGreaterThan(50);
    expect(r[1].status).toBe('token');
    expect(r[1].flags).toContain('repeat');
  });

  it('copying another DRep’s rationale from a different action earns nothing', () => {
    const r = run([v('x', 'a', 1, 'h1'), v('y', 'b', 2, 'h2')], { h1: ARGUMENT, h2: ARGUMENT });
    expect(r.find((q) => q.drep_id === 'y')!.status).toBe('token');
  });

  it('a group rationale on the same action counts in full for every DRep who posts it', () => {
    const r = run([v('x', 'a', 1, 'h1'), v('y', 'a', 2, 'h2')], { h1: ARGUMENT, h2: ARGUMENT });
    expect(r[0].score).toBe(r[1].score);
    expect(r.every((q) => q.flags.includes('shared'))).toBe(true);
  });

  it('one rationale for a bundle of actions submitted together counts on each', () => {
    const bundled = actions.map((a) => ({ ...a, tx_hash: 'same-tx' }));
    const r = run([v('d', 'a', 1, 'h'), v('d', 'b', 1, 'h'), v('d', 'c', 1, 'h')], { h: ARGUMENT }, bundled);
    expect(new Set(r.map((q) => q.score)).size).toBe(1);
    expect(r[0].score!).toBeGreaterThan(50);
  });

  it('a document covering several actions counts for each action it names', () => {
    const [A, B] = ['gov_action1' + 'a'.repeat(40), 'gov_action1' + 'b'.repeat(40)];
    const text = `${ARGUMENT} This covers ${A} and ${B}.`;
    const named = [
      { proposal_id: A, tx_hash: 't1', title: null, abstract: null, full_text: '' },
      { proposal_id: B, tx_hash: 't2', title: null, abstract: null, full_text: '' },
    ];
    const r = run([v('d', A, 1, 'h'), v('d', B, 2, 'h')], { h: text }, named);
    expect(r[1].flags).not.toContain('repeat');
    expect(r[1].score).toBe(r[0].score);
  });

  it('unreadable and not-yet-fetched documents are not scored', () => {
    const docs = new Map<string, CorpusDoc>([['h', { status: 'unreadable' }]]);
    const r = scoreCorpus([v('d', 'a', 1, 'h'), v('d', 'b', 1, 'missing')], docs, actions);
    expect(r.map((q) => q.status)).toEqual(['unreadable', 'pending']);
    expect(r.every((q) => q.score === null)).toBe(true);
  });

  it('results do not depend on input order', () => {
    const votes = [v('x', 'a', 5, 'h1'), v('y', 'b', 5, 'h2'), v('z', 'c', 3, 'h3')];
    const texts = { h1: ARGUMENT, h2: ARGUMENT, h3: 'Short note on this.' };
    const key = (rs: ReturnType<typeof run>) => rs.map((q) => `${q.drep_id}:${q.score}`).sort().join(',');
    expect(key(run(votes, texts))).toBe(key(run(votes.slice().reverse(), texts)));
  });
});

describe('rotation', () => {
  it('covers every unread document over successive hours', async () => {
    const { rotation } = await import('./run');
    const items = Array.from({ length: 10 }, (_, i) => i);
    const seen = new Set<number>();
    for (let h = 0; h < 3; h++) rotation(items, 4, h).forEach((x) => seen.add(x));
    expect(seen.size).toBe(10);
    expect(rotation(items, 20, 5)).toEqual(items);
  });
});
