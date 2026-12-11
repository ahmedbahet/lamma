import { it, expect } from 'vitest';
import { age } from './profiles.service';
import { profilePatch } from '@lamma/validation';
it('calculates age on the UTC birthday and rejects private identifiers and forged stats', () => {
  const dob = new Date('2000-11-02');
  expect(age(dob, new Date('2020-11-01'))).toBe(19);
  expect(age(dob, new Date('2020-11-02'))).toBe(20);
  for (const patch of [{ xp: 42 }, { fields: { birthDate: 'PUBLIC' } }, { userId: 'foreign' }, {}])
    expect(profilePatch.safeParse(patch).success).toBe(false);
});
