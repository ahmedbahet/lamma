import { expect, it } from 'vitest';
import { datingPreferencesInput, datingProfileInput } from './dating';

it('requires adult age ranges, distinct preference values and governorate-level regions', () => {
  const valid = {
    minAge: 18,
    maxAge: 35,
    genders: ['woman'],
    regions: ['cairo'],
    discoverable: true,
  };
  expect(datingPreferencesInput.safeParse(valid).success).toBe(true);
  for (const invalid of [
    { ...valid, minAge: 17 },
    { ...valid, minAge: 40 },
    { ...valid, genders: ['woman', 'woman'] },
    { ...valid, regions: ['neighborhood'] },
  ])
    expect(datingPreferencesInput.safeParse(invalid).success).toBe(false);
  const profile = {
    biography: '',
    gender: 'man',
    region: 'alexandria',
    showRegion: true,
    language: 'en',
    interests: [],
    games: [],
    prompts: [],
    photoIds: [],
  };
  expect(datingProfileInput.safeParse(profile).success).toBe(true);
  expect(
    datingProfileInput.safeParse({ ...profile, exactAddress: 'Synthetic street' }).success,
  ).toBe(false);
});
