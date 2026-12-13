import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
import { purgeStories } from '../../apps/media-worker/src/stories';

it('serializes the rolling publication cap across concurrent requests and early deletion', async () => {
  const f = await fixture();
  const owner = await f.account();
  const viewer = await f.account();
  const input = { clientId: randomUUID(), audience: 'CLOSE_FRIENDS', text: 'Synthetic' };
  const pair = [owner.id, viewer.id].sort();
  try {
    await f.db.friendship.create({ data: { lowId: pair[0]!, highId: pair[1]! } });
    const first = await owner.request('stories', 'POST', input);
    expect(first.status).toBe(200);
    const { id } = (await first.json()).data;
    expect((await (await owner.request('stories', 'POST', input)).json()).data.id).toBe(id);
    expect((await viewer.request('stories/' + id)).status).toBe(404);
    expect(
      (await owner.request('stories/close-friends', 'POST', { userId: viewer.id, enabled: true }))
        .status,
    ).toBe(200);
    expect((await viewer.request('stories/' + id)).status).toBe(200);

    const publishedAt = new Date();
    await f.db.storyPublication.createMany({
      data: Array.from({ length: 18 }, () => ({
        ownerId: owner.id,
        clientId: randomUUID(),
        publishedAt,
      })),
    });
    const results = await Promise.all(
      Array.from({ length: 3 }, () =>
        owner.request('stories', 'POST', { ...input, clientId: randomUUID() }),
      ),
    );
    expect(results.map((response) => response.status).sort()).toEqual([200, 429, 429]);
    expect((await owner.request('stories/' + id + '/delete', 'POST', {})).status).toBe(200);
    await purgeStories(f.db);
    expect(
      (await owner.request('stories', 'POST', { ...input, clientId: randomUUID() })).status,
    ).toBe(429);
  } finally {
    await f.db.story.deleteMany({ where: { ownerId: owner.id } });
    await f.close();
  }
}, 20000);
