import { channel } from 'node:diagnostics_channel';
import type { database } from '@lamma/database';
import { mediaLimits } from '@lamma/config/media-limits';
import { storage } from '@lamma/config/storage';

type Db = ReturnType<typeof database>;
export async function expireStories(db: Db, now = new Date()) {
  const result = await db.story.updateMany({
    where: { expiresAt: { lte: now }, expiredAt: null, deletedAt: null },
    data: { expiredAt: now },
  });
  channel('lamma.gauge').publish({ name: 'story_expirations', value: result.count });
  return result;
}

export async function purgeStories(db: Db, now = new Date()) {
  const due = { OR: [{ deletedAt: { lte: now } }, { deleteAt: { lte: now } }] };
  const rows = await db.story.findMany({
    where: {
      AND: [
        due,
        {
          // Keep the quarantine object in place until every signed PUT has expired.
          OR: [
            { media: null },
            {
              media: {
                asset: {
                  updatedAt: {
                    lte: new Date(now.getTime() - (mediaLimits.uploadGrantSeconds + 1) * 1000),
                  },
                },
              },
            },
          ],
        },
      ],
    },
    select: { id: true, media: { select: { assetId: true } } },
    orderBy: [{ deleteAt: 'asc' }, { id: 'asc' }],
    take: 10,
  });
  channel('lamma.gauge').publish({ name: 'story_purge_due', value: rows.length });
  for (const { id, media } of rows) {
    if (media) {
      const store = storage();
      const prefix = 'media/' + media.assetId + '/';
      const keys = await store.list(prefix);
      const quarantine = 'quarantine/' + media.assetId;
      await Promise.all([store.remove(quarantine), ...keys.map((key) => store.remove(key))]);
      if ((await store.list(prefix)).length || (await store.list(quarantine)).includes(quarantine))
        throw Error('STORY_STORAGE_REMAINS');
    }
    await db.$transaction(async (tx) => {
      const removed = await tx.story.deleteMany({ where: { id, ...due } });
      if (removed.count && media) await tx.mediaAsset.delete({ where: { id: media.assetId } });
    });
  }
  await db.storyPublication.deleteMany({
    where: { publishedAt: { lte: new Date(now.getTime() - 86400000) } },
  });
}
