/** A readable name for a governance action whose anchored metadata (and title) couldn't be retrieved or verified. */
const NAMES: Record<string, string> = {
  TreasuryWithdrawals: 'Treasury withdrawal',
  ParameterChange: 'Protocol parameter change',
  HardForkInitiation: 'Hard fork',
  NoConfidence: 'No-confidence motion',
  NewCommittee: 'Constitutional Committee update',
  UpdateCommittee: 'Constitutional Committee update',
  NewConstitution: 'New constitution',
  InfoAction: 'Info action',
};

export function untitledAction(actionType: string | null | undefined): string {
  const name = (actionType && NAMES[actionType]) ?? (actionType ? actionType.replace(/([a-z])([A-Z])/g, '$1 $2') : 'Governance action');
  return `${name} (title not available)`;
}
