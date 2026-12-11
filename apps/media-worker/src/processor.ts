import type { database } from '@lamma/database';
import { storage, fingerprint } from '@lamma/config/storage';
import { variants } from './images';
type Db = ReturnType<typeof database>;
export const day = 86400000;
export async function processAsset(db: Db, id: string) {
  const claimed = await db.mediaAsset.updateMany({
    where: { id, state: 'UPLOADED' },
    data: { state: 'PROCESSING' },
  });
  if (!claimed.count) return;
  const asset = await db.mediaAsset.findUniqueOrThrow({ where: { id } });
  const store = storage(),
    key = 'quarantine/' + id;
  const change = (state: 'REJECTED' | 'READY' | 'REVIEW_REQUIRED' | 'UPLOADED') =>
    db.mediaAsset.updateMany({
      where: { id, state: 'PROCESSING', updatedAt: asset.updatedAt },
      data: { state },
    });
  try {
    const bytes = await store.get(key, asset.bytes);
    if (asset.digest !== fingerprint(bytes)) {
      await change('REJECTED');
      return;
    }
    const output = await variants(bytes).catch(() => null);
    if (!output) {
      await change('REJECTED');
      return;
    }
    // No production safety provider has been approved. Hold for review.
    if (process.env.NODE_ENV === 'production') {
      await change('REVIEW_REQUIRED');
      return;
    }
    for (const [name, body] of Object.entries(output))
      await store.put('media/' + id + '/' + name, body);
    await change('READY');
  } catch (e) {
    await change('UPLOADED');
    throw e;
  }
}
export async function cleanup(db: Db, now = Date.now()) {
  await db.mediaAsset.updateMany({
    where: { state: 'UPLOAD_PENDING', createdAt: { lte: new Date(now - day) } },
    data: { state: 'DELETED' },
  });
  await db.mediaAsset.updateMany({
    where: { state: 'PROCESSING', updatedAt: { lt: new Date(now - 300000) } },
    data: { state: 'UPLOADED' },
  });
  const rows = await db.mediaAsset.findMany({
    where: {
      purgedAt: null,
      state: { in: ['DELETED', 'REJECTED', 'READY'] },
      createdAt: { lt: new Date(now - 301000) },
    },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });
  for (const row of rows) {
    const store = storage();
    await store.remove('quarantine/' + row.id);
    if (row.state !== 'READY')
      for (const name of ['profile.webp', 'display.webp', 'thumbnail.webp'])
        await store.remove('media/' + row.id + '/' + name);
    await db.mediaAsset.updateMany({
      where: { id: row.id, state: row.state },
      data: { purgedAt: new Date(now) },
    });
  }
}
