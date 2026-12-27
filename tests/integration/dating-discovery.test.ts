import { randomUUIDv7 } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';
import { fixture } from './profile-fixture';

it('filters ineligible profiles before ranking and binds dating photo delivery to the eligible pair', async () => {
  const image = 'synthetic thumbnail';
  const objects = createServer((req, res) => {
    if (req.method !== 'GET' || !req.url?.endsWith('/thumbnail.webp')) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Length', Buffer.byteLength(image));
    res.end(image);
  });
  objects.listen(0, '127.0.0.1');
  await once(objects, 'listening');
  vi.stubEnv('STORAGE_ENDPOINT', 'http://127.0.0.1:' + (objects.address() as AddressInfo).port);
  vi.stubEnv('STORAGE_BUCKET', 'synthetic-dating');
  vi.stubEnv('STORAGE_ACCESS_KEY', 'synthetic');
  vi.stubEnv('STORAGE_SECRET_KEY', 'synthetic');
  const f = await fixture();
  try {
    async function participant(
      gender: 'woman' | 'man',
      interests: string[] = [],
      games: string[] = [],
    ) {
      const account = await f.account();
      await f.db.user.update({
        where: { id: account.id },
        data: {
          ageAssurance: { create: { provider: 'mock', passedAt: new Date() } },
          datingEnrollment: { create: { optedInAt: new Date(), safetyVersion: 1 } },
          datingProfile: {
            create: {
              gender,
              region: 'cairo',
              language: 'ar-EG',
              interests,
              games,
              preferences: {
                create: {
                  minAge: 18,
                  maxAge: 90,
                  genders: [gender === 'woman' ? 'man' : 'woman'],
                  regions: [],
                  discoverable: true,
                },
              },
            },
          },
        },
      });
      return account;
    }
    const [
      viewer,
      shared,
      missing,
      noPass,
      noConsent,
      blocked,
      suspended,
      reverseBlocked,
      mismatch,
      hidden,
    ] = await Promise.all([
      participant('woman', ['Puzzles'], ['Trivia']),
      participant('man', ['puzzles'], ['Trivia']),
      ...Array.from({ length: 8 }, () => participant('man')),
    ]);
    const thumbnail = await f.db.mediaAsset.create({
      data: {
        ownerId: shared!.id,
        key: randomUUIDv7(),
        state: 'READY',
        bytes: 8,
        photo: { create: { slot: 1, audience: 'PRIVATE' } },
      },
    });
    await Promise.all([
      f.db.ageAssuranceRecord.delete({ where: { userId: noPass!.id } }),
      f.db.datingEnrollment.delete({ where: { userId: noConsent!.id } }),
      f.db.userBlock.create({ data: { ownerId: viewer!.id, targetId: blocked!.id } }),
      f.db.userBlock.create({ data: { ownerId: reverseBlocked!.id, targetId: viewer!.id } }),
      f.db.user.update({ where: { id: suspended!.id }, data: { state: 'SUSPENDED' } }),
      f.db.datingPreference.update({
        where: { userId: mismatch!.id },
        data: { regions: ['giza'] },
      }),
      f.db.userPrivacySettings.create({ data: { userId: hidden!.id, audience: 'PRIVATE' } }),
      f.db.datingProfile.update({
        where: { userId: shared!.id },
        data: { photoIds: [thumbnail.id] },
      }),
    ]);

    for (const ineligible of [noPass!, noConsent!, suspended!]) {
      const denied = await ineligible.request('dating/discover?limit=1');
      expect(denied.status).toBe(403);
      expect(await denied.json()).not.toHaveProperty('data');
    }
    const response = await viewer!.request('dating/discover?limit=1');
    expect(response.status).toBe(200);
    const first = (await response.json()).data;
    expect(first).toMatchObject({
      items: [
        {
          id: shared!.id,
          region: null,
          confidence: 45,
          answerSimilarity: null,
          sharedInterests: 1,
          illustrative: true,
        },
      ],
      nextCursor: shared!.id,
    });
    const second = (
      await (await viewer!.request('dating/discover?limit=1&cursor=' + first.nextCursor)).json()
    ).data;
    expect(second).toMatchObject({
      items: [{ id: missing!.id, confidence: 0, answerSimilarity: null }],
      nextCursor: null,
    });
    const photoPath = first.items[0].photos[0].slice('/api/v1/'.length);
    const photo = await viewer!.request(photoPath);
    const thumbnailBody = await photo.text();
    expect(photo.status, thumbnailBody).toBe(200);
    expect(photo.headers.get('content-type')).toBe('image/webp');
    expect(thumbnailBody).toBe(image);
    expect((await missing!.request(photoPath)).status).toBe(404);
    expect(
      (await viewer!.request('media/links/' + thumbnail.id + '?variant=thumbnail')).status,
    ).toBe(404);
    await f.db.userBlock.create({ data: { ownerId: shared!.id, targetId: viewer!.id } });
    expect((await viewer!.request(photoPath)).status).toBe(404);
  } finally {
    vi.unstubAllEnvs();
    objects.close();
    await f.close();
  }
}, 25000);
