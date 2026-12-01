import { describe, expect, it } from 'vitest';
import { closestParty, placeDrep } from './infer';
import { predict, type PartyProposal, type ProposalTag } from './platforms';

const tw = (id: string, tag: Omit<ProposalTag, 'proposal_id'>): PartyProposal => ({
  proposal_id: id, action_type: 'TreasuryWithdrawals', tag: { proposal_id: id, ...tag }, small_pools: null,
});

const founderResearch = (id: string) => tw(id, { founding_entity: true, purpose: 'core_research', withdrawal_ada: 30_000_000, accountability: 'weak' });
const founderStructured = (id: string) => tw(id, { founding_entity: true, purpose: 'integrations_defi', withdrawal_ada: 2_000_000, accountability: 'strong' });
const communityTool = (id: string) => tw(id, { founding_entity: false, purpose: 'public_goods', withdrawal_ada: 300_000, accountability: 'strong' });
const looseGrant = (id: string) => tw(id, { founding_entity: false, purpose: 'public_goods', withdrawal_ada: 200_000, accountability: 'weak' });
const founderTooling = (id: string) => tw(id, { founding_entity: true, purpose: 'public_goods', withdrawal_ada: 1_000_000, accountability: 'strong' });
const marketing = (id: string) => tw(id, { founding_entity: false, purpose: 'marketing_events', withdrawal_ada: 8_000_000, accountability: 'weak' });

function world() {
  const ps: PartyProposal[] = [];
  for (let i = 0; i < 6; i++) ps.push(founderResearch(`fr${i}`), founderStructured(`fs${i}`), communityTool(`ct${i}`), looseGrant(`lg${i}`), founderTooling(`ft${i}`), marketing(`mk${i}`));
  return { ps, map: new Map(ps.map((p) => [p.proposal_id, p])) };
}

describe('predict', () => {
  it('separates Guardians from Decentralists on a well-structured founding-entity request', () => {
    const p = founderStructured('x');
    expect(predict('guardians', p)).toBe(1);
    expect(predict('decentralists', p)).toBe(0);
  });
  it('only Roadmap has a stance on hard forks', () => {
    const p: PartyProposal = { proposal_id: 'h', action_type: 'HardForkInitiation', tag: null, small_pools: null };
    expect(predict('roadmap', p)).toBe(1);
    expect(predict('guardians', p)).toBeNull();
  });
  it('untagged treasury requests have no stance', () => {
    expect(predict('growth', { proposal_id: 'u', action_type: 'TreasuryWithdrawals', tag: null, small_pools: null })).toBeNull();
  });
});

describe('placeDrep', () => {
  const { ps, map } = world();
  const voteAs = (fn: (p: PartyProposal) => boolean) => ps.map((p) => ({ proposal_id: p.proposal_id, vote: (fn(p) ? 'yes' : 'no') as 'yes' | 'no' }));

  it('places a fiscal hawk with the Guardians', () => {
    const r = placeDrep(voteAs((p) => p.tag!.accountability === 'strong'), map);
    expect(r.party).toBe('guardians');
    expect(r.scores.guardians.agree).toBe(r.scores.guardians.total);
  });
  it('places a public-goods funder with the Commons', () => {
    expect(placeDrep(voteAs((p) => p.tag!.purpose === 'public_goods'), map).party).toBe('commons');
  });
  it('places a DRep who rejects every founding-entity request with the Decentralists', () => {
    expect(placeDrep(voteAs((p) => !p.tag!.founding_entity), map).party).toBe('decentralists');
  });
  it('places a yes-to-everything DRep with the Roadmap party only if the margin is clear', () => {
    const r = placeDrep(voteAs(() => true), map);
    expect(['roadmap', 'independent']).toContain(r.party);
  });
  it('keeps thin records Independent', () => {
    const r = placeDrep(voteAs((p) => p.tag!.accountability === 'strong').slice(0, 8), map);
    expect(r.party).toBe('independent');
  });
  it('ignores abstains', () => {
    const r = placeDrep(ps.map((p) => ({ proposal_id: p.proposal_id, vote: 'abstain' as const })), map);
    expect(r.scorable).toBe(0);
    expect(r.party).toBe('independent');
  });
});

describe('closestParty', () => {
  it('matches a decentralization-first quiz taker to the Decentralists', () => {
    const r = closestParty({ small_dreps: { value: 1, weight: 2 }, pool_decentralization: { value: 1, weight: 2 }, treasury_spending: { value: 0.3, weight: 1 } });
    expect(r[0].id).toBe('decentralists');
  });
  it('matches a spend-to-grow quiz taker to Growth or Roadmap', () => {
    const r = closestParty({ treasury_spending: { value: 0.9, weight: 2 }, protocol_change: { value: 0.8, weight: 1 }, small_dreps: { value: 0.3, weight: 1 } });
    expect(['growth', 'roadmap']).toContain(r[0].id);
  });
});
