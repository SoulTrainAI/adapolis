/** Which monster each kind of governance action becomes. The action isn't good or bad; the deadline is the enemy. */
export type BeastId = 'dragon' | 'sphinx' | 'hydra' | 'golem' | 'cerberus' | 'phoenix' | 'kraken';

export const BEASTS: Record<BeastId, { name: string; action: string; blurb: string }> = {
  dragon: { name: 'Dragon', action: 'Treasury withdrawal', blurb: 'Sleeps on a pile of ADA.' },
  sphinx: { name: 'Sphinx', action: 'Info action', blurb: 'Asks a question and waits.' },
  hydra: { name: 'Hydra', action: 'Hard fork', blurb: 'One body, more than one head.' },
  golem: { name: 'Golem', action: 'Protocol change', blurb: 'Runs on exact instructions.' },
  cerberus: { name: 'Cerberus', action: 'Committee update', blurb: 'Guards the gate, with several opinions.' },
  phoenix: { name: 'Phoenix', action: 'New constitution', blurb: 'Burns down, starts again.' },
  kraken: { name: 'Kraken', action: 'No confidence', blurb: 'Drags the whole ship under.' },
};

const BY_ACTION: Record<string, BeastId> = {
  TreasuryWithdrawals: 'dragon',
  TreasuryWithdrawal: 'dragon',
  InfoAction: 'sphinx',
  HardForkInitiation: 'hydra',
  ParameterChange: 'golem',
  NewCommittee: 'cerberus',
  UpdateCommittee: 'cerberus',
  NewConstitution: 'phoenix',
  NoConfidence: 'kraken',
};

export const beastFor = (actionType: string): BeastId => BY_ACTION[actionType] ?? 'sphinx';
