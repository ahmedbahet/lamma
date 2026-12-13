import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { storyRetention } from '../../apps/api/src/stories/story-retention';
import { fixture } from './profile-fixture';

it('enforces story retention, media ownership, and concurrent vote uniqueness', async () => {
  const f = await fixture();
  const ids: string[] = [];
  try {
    const owner = await f.account();
    const viewer = await f.account();
    ids.push(owner.id, viewer.id);
    const data = {
      ownerId: owner.id,
      clientId: randomUUID(),
      audience: 'EVERYONE' as const,
      ...storyRetention(new Date('2027-08-31T23:59:58.123Z')),
    };
    await expect(
      f.db.story.create({ data: { ...data, deleteAt: data.expiresAt } }),
    ).rejects.toThrow();
    const story = await f.db.story.create({
      data: { ...data, poll: { create: { question: 'Synthetic?', options: ['Yes', 'No'] } } },
    });
    const foreignAsset = await f.db.mediaAsset.create({
      data: { ownerId: viewer.id, key: randomUUID(), bytes: 10, storyOnly: true },
    });
    await expect(
      f.db.storyMedia.create({
        data: { storyId: story.id, ownerId: owner.id, assetId: foreignAsset.id },
      }),
    ).rejects.toThrow();
    const vote = (choice: number) =>
      f.db.storyPollVote.create({ data: { storyId: story.id, userId: viewer.id, choice } });
    const outcomes = await Promise.allSettled([vote(0), vote(1)]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    await expect(
      f.db.closeFriend.create({ data: { ownerId: owner.id, friendId: owner.id } }),
    ).rejects.toThrow();
    await f.db.story.delete({ where: { id: story.id } });
    expect(await f.db.storyPollVote.count({ where: { storyId: story.id } })).toBe(0);
  } finally {
    await f.db.story.deleteMany({ where: { ownerId: { in: ids } } });
    await f.close();
  }
}, 20000);
