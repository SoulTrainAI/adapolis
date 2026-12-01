/**
 * The five ADApolis parties. Each platform turns into a predicted vote on a
 * proposal (yes, no, or no stance), and DReps are placed by how often their
 * votes agree. Shared by the server and the browser.
 *
 * Parties describe positions, never organisations. They are display, card
 * traits and matching only: never points, Draft Cost or prizes (Cardinal Rule).
 */

export type PartyId = 'roadmap' | 'guardians' | 'growth' | 'decentralists' | 'commons';
export type Affiliation = PartyId | 'independent';

export type Purpose = 'core_research' | 'integrations_defi' | 'marketing_events' | 'public_goods' | 'governance_ops' | 'other';

export interface ProposalTag {
  proposal_id: string;
  founding_entity: boolean;
  purpose: Purpose;
  withdrawal_ada: number | null;
  accountability: 'strong' | 'weak';
  reason?: string | null;
  source?: 'ai' | 'admin';
}

/** A proposal as the platforms see it. Tags exist only for treasury withdrawals. */
export interface PartyProposal {
  proposal_id: string;
  action_type: string;
  tag: ProposalTag | null;
  /** ParameterChange only: +1 if it helps small stake pools, -1 if it hurts them */
  small_pools: 1 | -1 | null;
}

export interface Party {
  id: PartyId;
  name: string;
  short: string;
  tagline: string;
  /** Tailwind text/border colour stem, e.g. 'sky' */
  color: string;
  yes: string[];
  no: string[];
  /** Where the platform sits on each quiz topic, 0 = disagree, 1 = agree */
  quiz: Record<string, number>;
}

/** Withdrawals at or above this are "large". */
export const LARGE_ADA = 5_000_000;

export const PARTIES: Party[] = [
  {
    id: 'roadmap',
    name: 'Roadmap Party',
    short: 'Roadmap',
    tagline: 'Keep building the core protocol with the teams that built it.',
    color: 'sky',
    yes: ['Core development and research (scaling, post-quantum security)', 'Hard forks and protocol upgrades', 'Budgets from the founding entities and Intersect'],
    no: [],
    quiz: { treasury_spending: 0.75, protocol_change: 0.9, small_dreps: 0.3, pool_decentralization: 0.4 },
  },
  {
    id: 'guardians',
    name: 'Treasury Guardians',
    short: 'Guardians',
    tagline: 'Spend the treasury like it is your own money.',
    color: 'amber',
    yes: ['Small and mid-size requests with milestones, escrow, oversight or open bidding, from anyone'],
    no: ['Requests without milestones or oversight, from anyone', 'Large lump sums'],
    quiz: { treasury_spending: 0.15, protocol_change: 0.4, small_dreps: 0.55, pool_decentralization: 0.5 },
  },
  {
    id: 'growth',
    name: 'Growth Party',
    short: 'Growth',
    tagline: 'Adoption is the emergency.',
    color: 'emerald',
    yes: ['DeFi, stablecoins and integrations', 'Business development, marketing and events'],
    no: ['Long-horizon research budgets'],
    quiz: { treasury_spending: 0.85, protocol_change: 0.75, small_dreps: 0.35, pool_decentralization: 0.4 },
  },
  {
    id: 'decentralists',
    name: 'Decentralists',
    short: 'Decentralists',
    tagline: 'Spread power away from any single center.',
    color: 'violet',
    yes: ['Settings that help small stake pools', 'Community-run public goods'],
    no: ['Founding-entity budgets, however well structured', 'Settings that favor large pool operators'],
    quiz: { treasury_spending: 0.35, protocol_change: 0.4, small_dreps: 0.95, pool_decentralization: 0.95 },
  },
  {
    id: 'commons',
    name: 'Commons',
    short: 'Commons',
    tagline: 'Fund the public goods everyone uses.',
    color: 'rose',
    yes: ['Open-source tooling, education, community hubs and small grants', 'Governance tools and operations'],
    no: ['Large budgets from institutions, and large marketing or event budgets'],
    quiz: { treasury_spending: 0.6, protocol_change: 0.5, small_dreps: 0.75, pool_decentralization: 0.7 },
  },
];

export const INDEPENDENT = { id: 'independent' as const, name: 'Independent', short: 'Independent', tagline: 'No single platform fits their votes.', color: 'slate' };

export const AFFILIATIONS: Affiliation[] = [...PARTIES.map((p) => p.id), 'independent'];

export function partyInfo(id: Affiliation | string | null | undefined): { id: Affiliation; name: string; short: string; tagline: string; color: string } | null {
  if (!id) return null;
  if (id === 'independent') return INDEPENDENT;
  return PARTIES.find((p) => p.id === id) ?? null;
}

type Stance = 1 | 0 | null;

/** The vote a platform predicts: 1 yes, 0 no, null no stance. */
export function predict(party: PartyId, p: PartyProposal): Stance {
  if (p.action_type === 'HardForkInitiation') return party === 'roadmap' ? 1 : null;
  if (p.action_type === 'ParameterChange') {
    if (p.small_pools === null) return null;
    if (party === 'decentralists') return p.small_pools === 1 ? 1 : 0;
    return null;
  }
  if (p.action_type !== 'TreasuryWithdrawals' || !p.tag) return null;

  const t = p.tag;
  const large = (t.withdrawal_ada ?? 0) >= LARGE_ADA;
  const strong = t.accountability === 'strong';
  switch (party) {
    case 'roadmap':
      if (t.purpose === 'core_research' || t.founding_entity || t.purpose === 'governance_ops') return 1;
      return null;
    case 'guardians':
      if (!strong) return 0;
      if (large) return null;
      return 1;
    case 'growth':
      if (t.purpose === 'integrations_defi' || t.purpose === 'marketing_events') return 1;
      if (t.purpose === 'core_research') return 0;
      return null;
    case 'decentralists':
      if (t.founding_entity) return 0;
      if (t.purpose === 'public_goods') return 1;
      return null;
    case 'commons':
      if (t.purpose === 'public_goods' || (t.purpose === 'governance_ops' && !t.founding_entity)) return 1;
      if (large && (t.founding_entity || t.purpose === 'marketing_events')) return 0;
      return null;
  }
}
