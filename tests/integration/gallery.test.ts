import { it, expect } from 'vitest';
import { randomUUID, randomUUIDv7 } from 'node:crypto';
import { fixture } from './profile-fixture';
import { storage } from '../../packages/config/src/storage';
import { processAsset } from '../../apps/media-worker/src/processor';
import { galleryView } from '../../packages/validation/src';
it('serializes eleven uploads, keeps primary separate and revokes links on privacy, block and replacement', async () => {
  const f = await fixture(),
    a = await f.account(),
    b = await f.account();
  const ids: string[] = [];
  const body = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const change = (input: object) => a.request('gallery', 'POST', input);
  const details = { caption: 'صورة', audience: 'PUBLIC' };
  async function upload() {
    const ticket = await a.request('media/uploads', 'POST', {
      idempotencyKey: randomUUID(),
      bytes: body.length,
    });
    const { id, url } = (await ticket.json()).data;
    ids.push(id);
    expect((await fetch(url, { method: 'PUT', headers: { 'if-none-match': '*' }, body })).ok).toBe(
      true,
    );
    expect((await a.request('media/uploads/' + id + '/complete', 'POST', {})).ok).toBe(true);
    await processAsset(f.db, id);
    await expect
      .poll(async () => (await f.db.mediaAsset.findUniqueOrThrow({ where: { id } })).state, {
        timeout: 10000,
      })
      .toBe('READY');
    return id as string;
  }
  try {
    await a.request('profiles/me', 'PATCH', { fields: { gallery: 'PUBLIC' } });
    const uploaded = await Promise.all(Array.from({ length: 11 }, upload));
    const add = (assetId: string, primary = false) =>
      change({ action: 'add', assetId, primary, ...details });
    const results = await Promise.all(uploaded.map((id) => add(id)));
    expect(results.map((r) => r.status).sort()).toEqual([...Array(10).fill(200), 409]);
    const list = async () =>
      galleryView.parse((await (await a.request('gallery/' + a.username)).json()).data);
    const rows = await list();
    expect(rows.map((r) => r.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const extra = uploaded[results.findIndex((r) => r.status === 409)]!;
    expect((await add(extra, true)).status).toBe(200);
    expect(await list()).toHaveLength(11);
    const order = rows.map((r) => r.assetId).reverse();
    expect((await change({ action: 'order', ids: order })).status).toBe(200);
    expect((await list())[1]?.assetId).toBe(order[0]);
    const assetId = order[0]!;
    const path = 'media/links/' + assetId + '?variant=display';
    const link = (await (await b.request(path)).json()).data.url.slice(8);
    expect((await b.request(link)).status).toBe(200);
    const created = await a.request('communities', 'POST', {
      requestId: randomUUIDv7(),
      name: 'Photos',
      description: '',
      category: '',
      language: '',
      rules: '',
      visibility: 'PRIVATE',
      imageId: null,
      coverId: null,
    });
    const communityId = (await created.json()).data.id;
    const communityPath = 'communities/' + communityId;
    await b.request(communityPath, 'POST', { op: 'join' });
    await a.request(communityPath, 'POST', { op: 'acceptRequest', userId: b.id });
    await change({ action: 'edit', assetId, ...details, audience: 'PRIVATE' });
    expect(
      (
        await a.request(communityPath + '/posts', 'POST', {
          requestId: randomUUIDv7(),
          kind: 'PHOTO',
          text: '',
          assetId,
        })
      ).status,
    ).toBe(200);
    const communityLink = await b.request(path);
    expect(communityLink.status).toBe(200);
    const communityUrl = (await communityLink.json()).data.url.slice(8);
    expect((await b.request(communityUrl)).status).toBe(200);
    await b.request(communityPath, 'POST', { op: 'leave' });
    expect((await b.request(communityUrl)).status).toBe(404);
    await a.request('profiles/me', 'PATCH', {
      audience: 'FRIENDS',
      fields: { gallery: 'FRIENDS' },
    });
    await change({ action: 'edit', assetId, ...details, audience: 'FRIENDS' });
    expect((await b.request('gallery/' + a.username)).status).toBe(404);
    expect((await b.request(link)).status).toBe(404);
    const ids = [a.id, b.id].sort() as [string, string];
    await f.db.friendship.create({ data: { lowId: ids[0], highId: ids[1] } });
    expect((await b.request('gallery/' + a.username)).status).toBe(200);
    expect((await b.request(link)).status).toBe(200);
    await f.db.friendship.delete({ where: { lowId_highId: { lowId: ids[0], highId: ids[1] } } });
    expect((await b.request(link)).status).toBe(404);
    await a.request('profiles/me', 'PATCH', { audience: 'PUBLIC', fields: { gallery: 'PUBLIC' } });
    await change({ action: 'edit', assetId, ...details });
    await change({ action: 'edit', assetId, ...details, audience: 'PRIVATE' });
    expect((await b.request(link)).status).toBe(404);
    await change({ action: 'edit', assetId, ...details });
    await f.db.userBlock.create({ data: { ownerId: b.id, targetId: a.id } });
    expect((await b.request(link)).status).toBe(404);
    await f.db.userBlock.deleteMany({ where: { ownerId: b.id } });
    expect((await b.request(link)).status).toBe(200);
    const replacement = await upload();
    expect(
      (await change({ action: 'replace', assetId: replacement, previous: assetId, ...details }))
        .status,
    ).toBe(200);
    expect((await b.request(link)).status).toBe(404);
    expect((await change({ action: 'delete', assetId: replacement })).status).toBe(200);
    expect(await list()).toHaveLength(10);
  } finally {
    const store = storage();
    for (const id of ids) {
      for (const key of [
        'quarantine/' + id,
        ...['profile', 'display', 'thumbnail'].map((n) => 'media/' + id + '/' + n + '.webp'),
      ])
        await store.remove(key);
    }
    await f.close();
  }
}, 90000);
