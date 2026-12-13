import type { database } from '@lamma/database';
import { storage, fingerprint, sniffVideo, sniffVoice } from '@lamma/config/storage';
import { mediaLimits } from '@lamma/config/media-limits';
import { variants } from './images';
import { videoVariants } from './video';
import { voiceVariants } from './voice';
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
  const change = (
    state: 'REJECTED' | 'READY' | 'REVIEW_REQUIRED' | 'UPLOADED',
    waveform?: number[],
  ) =>
    db.mediaAsset.updateMany({
      where: { id, state: 'PROCESSING', updatedAt: asset.updatedAt },
      data: { state, waveform },
    });
  try {
    const bytes = await store.get(
      key,
      asset.bytes,
      asset.video
        ? asset.storyOnly
          ? mediaLimits.storyVideo
          : mediaLimits.video
        : asset.voice
          ? mediaLimits.voice
          : mediaLimits.photo,
    );
    if (
      asset.digest !== fingerprint(bytes) ||
      bytes.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ||
      (asset.video && (!asset.format || sniffVideo(bytes) !== asset.format)) ||
      (asset.voice && (!asset.format || sniffVoice(bytes) !== asset.format))
    ) {
      await change('REJECTED');
      return;
    }
    const processed = await (
      asset.voice
        ? voiceVariants(bytes, asset.format!)
        : (asset.video
            ? videoVariants(
                bytes,
                asset.format!,
                asset.storyOnly
                  ? {
                      startMs: asset.trimStartMs ?? 0,
                      durationMs: asset.trimDurationMs ?? mediaLimits.storySeconds * 1000,
                    }
                  : undefined,
              )
            : variants(bytes)
          ).then((output) => ({
            output,
            waveform: undefined,
          }))
    ).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' && error.syscall?.startsWith('spawn ')) throw error;
      return null;
    });
    if (!processed) {
      await change('REJECTED');
      return;
    }
    // No production safety provider has been approved. Hold for review.
    if (process.env.NODE_ENV === 'production') {
      await change('REVIEW_REQUIRED');
      return;
    }
    for (const [name, body] of Object.entries(processed.output))
      await store.put('media/' + id + '/' + name, body);
    await change('READY', processed.waveform);
  } catch (e) {
    await change('UPLOADED');
    throw e;
  }
}
export async function cleanup(db: Db, now = Date.now()) {
  await db.$transaction(async (tx) => {
    const unboundStories = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM media_assets a WHERE a.story_only
        AND a.state IN ('READY', 'REVIEW_REQUIRED') AND a.created_at <= ${new Date(now - day)}
        AND NOT EXISTS (SELECT 1 FROM story_media s WHERE s.asset_id = a.id)
      LIMIT 100 FOR UPDATE SKIP LOCKED`;
    if (unboundStories.length)
      await tx.mediaAsset.updateMany({
        where: { id: { in: unboundStories.map(({ id }) => id) }, storyMedia: null },
        data: { state: 'DELETED', purgedAt: null },
      });
    const stale = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM media_assets a WHERE a.chat_only
        AND a.state IN ('READY', 'REVIEW_REQUIRED') AND a.created_at <= ${new Date(now - day)}
        AND NOT EXISTS (
          SELECT 1 FROM message_attachments ma JOIN messages m ON m.id = ma.message_id
          WHERE ma.asset_id = a.id AND m.deleted_at IS NULL
        )
      LIMIT 100 FOR UPDATE SKIP LOCKED`;
    if (stale.length)
      await tx.mediaAsset.updateMany({
        where: {
          id: { in: stale.map(({ id }) => id) },
          OR: [{ attachment: null }, { attachment: { message: { deletedAt: { not: null } } } }],
        },
        data: { state: 'DELETED', purgedAt: null },
      });
  });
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
      OR: [
        { storyOnly: false },
        { updatedAt: { lt: new Date(now - (mediaLimits.uploadGrantSeconds + 1) * 1000) } },
      ],
      createdAt: { lt: new Date(now - 301000) },
    },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });
  for (const row of rows) {
    const store = storage();
    await store.remove('quarantine/' + row.id);
    if (row.state !== 'READY')
      for (const name of row.video
        ? ['video.mp4', 'poster.webp']
        : row.voice
          ? ['voice.m4a']
          : ['profile.webp', 'display.webp', 'thumbnail.webp'])
        await store.remove('media/' + row.id + '/' + name);
    await db.mediaAsset.updateMany({
      where: { id: row.id, state: row.state },
      data: { purgedAt: new Date(now) },
    });
  }
}
