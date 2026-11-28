import { describe, expect, it } from 'vitest';
import { recentVotes, type ProposalRow } from './recent-votes';

const p = (id: string, proposed: number, status: string, end: number | null): ProposalRow => ({
  proposal_id: id,
  tx_hash: `tx${id}`,
  cert_index: 0,
  title: `**Action** ${id}`,
  action_type: 'InfoAction',
  proposed_epoch: proposed,
  status,
  ratified_epoch: null,
  expired_epoch: end,
  voting_ends_epoch: end,
});

const t = (epoch: number) => new Date((1596059091 + (epoch - 208) * 432000 + 100) * 1000).toISOString();

describe('recentVotes', () => {
  const proposals = [p('a', 600, 'expired', 606), p('b', 610, 'expired', 616), p('c', 668, 'active', null), p('d', 500, 'expired', 506)];
  const periods = [{ from: 590, to: null }];

  it('lists votes, missed and pending actions newest first, skipping ones from before registration', () => {
    const rows = recentVotes(proposals, [{ proposal_id: 'a', vote: 'Yes', block_time: t(601), rationale_url: null }], periods, 670);
    expect(rows.map((r) => [r.proposal_id, r.vote])).toEqual([
      ['c', 'pending'],
      ['b', 'missed'],
      ['a', 'yes'],
    ]);
    expect(rows[2].title).toBe('Action a');
    expect(rows[0].url).toBe('https://gov.tools/governance_actions/txc#0');
  });

  it('names untitled actions by type', () => {
    const rows = recentVotes([{ ...p('u', 660, 'expired', 666), title: null, action_type: 'TreasuryWithdrawals' }], [], periods, 670);
    expect(rows[0].title).toBe('Treasury withdrawal (title not available)');
  });

  it('caps the list', () => {
    const many = Array.from({ length: 40 }, (_, i) => p(`x${i}`, 600 + i, 'expired', 606 + i));
    expect(recentVotes(many, [], periods, 700)).toHaveLength(25);
  });
});
