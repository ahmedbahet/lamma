import type { AccountState } from '@lamma/database';
const transitions: Record<AccountState, AccountState[]> = {
  UNVERIFIED: ['PHONE_VERIFIED'],
  PHONE_VERIFIED: ['REGISTRATION_PENDING'],
  REGISTRATION_PENDING: ['ACTIVE'],
  ACTIVE: ['RESTRICTED', 'SUSPENDED', 'DEACTIVATED', 'DELETION_PENDING'],
  RESTRICTED: ['ACTIVE', 'SUSPENDED', 'DELETION_PENDING'],
  SUSPENDED: ['ACTIVE', 'RESTRICTED'],
  DEACTIVATED: ['ACTIVE', 'DELETION_PENDING'],
  DELETION_PENDING: ['DELETED'],
  DELETED: [],
};
export function transition(from: AccountState, to: AccountState) {
  if (!transitions[from].includes(to)) throw Error('DENIED');
  return to;
}
export function registrationState() {
  return transition(
    transition(transition('UNVERIFIED', 'PHONE_VERIFIED'), 'REGISTRATION_PENDING'),
    'ACTIVE',
  );
}
