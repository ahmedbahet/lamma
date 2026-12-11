import { it, expect } from 'vitest';
import { allows } from './index';
const a = { id: 'a', state: 'ACTIVE', restrictedFeatures: [] };
const r = { ownerId: 'b', blocked: false, audience: 'PUBLIC' } as const;
it('enforces blocks across surfaces and mutes only notifications', () => {
  for (const action of [
    'messages',
    'calls',
    'invites',
    'discovery',
    'dating',
    'crushes',
    'stories',
    'profile',
    'friends',
    'media',
    'notify',
  ] as const) {
    expect(allows(a, action, { ...r, blocked: true })).toBe(false);
    expect(allows(a, action, { ...r, muted: true })).toBe(action !== 'notify');
  }
  expect(allows({ ...a, state: 'RESTRICTED', restrictedFeatures: ['calls'] }, 'calls', r)).toBe(
    false,
  );
  expect(allows({ ...a, state: 'SUSPENDED' }, 'profile', r)).toBe(false);
});
it('scopes roles to the community or MFA-protected review', () => {
  const actor = {
    ...a,
    community: { id: 'c', role: 'moderator' },
    staff: { role: 'admin', mfa: true },
  } as const;
  expect(allows(actor, 'review', r)).toBe(true);
  expect(allows({ ...actor, staff: { role: 'admin', mfa: false } }, 'review', r)).toBe(false);
  expect(allows(actor, 'moderate', { ...r, communityId: 'c' })).toBe(true);
  expect(allows(actor, 'manage', { ...r, communityId: 'c' })).toBe(false);
  expect(allows(actor, 'moderate', { ...r, communityId: 'd' })).toBe(false);
  expect(allows(actor, 'media', { ...r, audience: 'PRIVATE' })).toBe(false);
});
