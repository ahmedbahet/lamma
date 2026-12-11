import { expect, it } from 'vitest';
import { registrationState, transition } from '../account.policy';
import { mayUseFeature } from '@lamma/permissions';
it('requires the full registration path and makes deletion terminal', () => {
  expect(registrationState()).toBe('ACTIVE');
  expect(() => transition('UNVERIFIED', 'ACTIVE')).toThrow();
  expect(() => transition('ACTIVE', 'DELETED')).toThrow();
  expect(transition('DELETION_PENDING', 'DELETED')).toBe('DELETED');
  expect(() => transition('DELETED', 'ACTIVE')).toThrow();
});
it('enforces restrictions by feature and denies suspended accounts', () => {
  const account = { state: 'RESTRICTED', restrictedFeatures: ['messages'] };
  expect(mayUseFeature(account, 'messages')).toBe(false);
  expect(mayUseFeature(account, 'games')).toBe(true);
  expect(mayUseFeature({ ...account, state: 'SUSPENDED' }, 'games')).toBe(false);
});
