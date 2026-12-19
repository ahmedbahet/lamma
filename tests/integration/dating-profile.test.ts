import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('keeps private dating data on account-scoped endpoints and validates gallery ownership and region', async () => {
  const f = await fixture();
  try {
    const owner = await f.account();
    const other = await f.account();
    const [ready, unready, foreign] = await Promise.all([
      f.db.mediaAsset.create({
        data: { ownerId: owner.id, key: randomUUIDv7(), bytes: 8, state: 'READY' },
      }),
      f.db.mediaAsset.create({ data: { ownerId: owner.id, key: randomUUIDv7(), bytes: 8 } }),
      f.db.mediaAsset.create({
        data: { ownerId: other.id, key: randomUUIDv7(), bytes: 8, state: 'READY' },
      }),
    ]);
    await f.db.userPhoto.createMany({
      data: [ready, unready, foreign].map(({ ownerId, id }, slot) => ({
        ownerId,
        assetId: id,
        slot,
      })),
    });
    const profile = {
      biography: 'Synthetic dating biography',
      gender: 'woman',
      region: 'cairo',
      showRegion: false,
      language: 'ar-EG',
      interests: ['Board games'],
      games: [],
      prompts: [{ key: 'ideal_day', answer: 'Synthetic answer' }],
      photoIds: [ready.id],
    };
    const prefs = {
      minAge: 21,
      maxAge: 40,
      genders: ['man'],
      regions: ['giza'],
      discoverable: true,
    };
    const save = (body: unknown) => owner.request('dating/profile', 'PUT', body);
    expect((await save(profile)).status).toBe(403);
    for (const account of [owner, other]) {
      expect(
        (await account.request('dating/assurance/mock', 'POST', { syntheticAccount: true })).status,
      ).toBe(200);
      expect(
        (await account.request('dating/enrollment', 'PUT', { optedIn: true, safetyVersion: 1 }))
          .status,
      ).toBe(200);
    }
    expect((await owner.request('dating/preferences', 'PUT', prefs)).status).toBe(409);
    for (const invalid of [
      { ...profile, region: '5 Fictional Street' },
      { ...profile, latitude: 20 },
      { ...profile, photoIds: [foreign.id] },
      { ...profile, photoIds: [unready.id] },
      { ...profile, photoIds: [ready.id, ready.id] },
    ])
      expect((await save(invalid)).status).toBe(400);
    expect((await (await save(profile)).json()).data).toEqual(profile);
    expect(
      (await owner.request('dating/preferences', 'PUT', { ...prefs, minAge: 45 })).status,
    ).toBe(400);
    expect((await (await owner.request('dating/preferences', 'PUT', prefs)).json()).data).toEqual(
      prefs,
    );
    expect((await (await other.request('dating/profile')).json()).data).toBeNull();
    expect((await other.request('dating/profile?userId=' + owner.id)).status).toBe(400);
    const publicProfile = await (await other.request('profiles/' + owner.username)).text();
    expect(publicProfile).not.toContain(profile.biography);
    expect(publicProfile).not.toContain(profile.prompts[0]?.answer);
    expect(publicProfile).not.toContain(ready.id);
    await f.db.userPhoto.delete({ where: { assetId: ready.id } });
    expect((await (await owner.request('dating/profile')).json()).data.photoIds).toEqual([]);
  } finally {
    await f.close();
  }
}, 20000);
