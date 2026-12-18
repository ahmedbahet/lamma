import { expect, it } from 'vitest';
import { MockAgeAssuranceProvider } from './age-assurance';
import { enrollmentState } from './dating.policy';

const now = new Date('2026-12-18T00:00:00Z');
const account = {
  id: 'synthetic',
  state: 'ACTIVE',
  restrictedFeatures: [],
  profile: { birthDate: new Date('2008-12-18') },
  ageAssurance: { provider: 'mock' },
  datingEnrollment: { safetyVersion: 1 },
};

it('refuses the production mock and only passes adult fixtures', async () => {
  expect(() => new MockAgeAssuranceProvider('production')).toThrow();
  const mock = new MockAgeAssuranceProvider('test');
  await expect(mock.passes(account.profile.birthDate, now)).resolves.toBe(true);
  await expect(mock.passes(new Date('2008-12-19'), now)).resolves.toBe(false);
  await expect(mock.passes(new Date('2008-02-29'), new Date('2026-02-28'))).resolves.toBe(false);
});

it('requires current acknowledgement, enrollment, an adult mock pass, and account access', () => {
  expect(enrollmentState(account, 'mock', now).eligible).toBe(true);
  for (const denied of [
    { ...account, datingEnrollment: null },
    { ...account, datingEnrollment: { safetyVersion: 0 } },
    { ...account, ageAssurance: null },
    { ...account, ageAssurance: { provider: 'obsolete' } },
    { ...account, state: 'SUSPENDED' },
    { ...account, state: 'RESTRICTED', restrictedFeatures: ['dating'] },
  ])
    expect(enrollmentState(denied, 'mock', now).eligible).toBe(false);
  expect(enrollmentState(account, undefined, now).eligible).toBe(false);
});
