import { channel } from 'node:diagnostics_channel';
import { Queue, Worker } from 'bullmq';
import type { database } from '@lamma/database';
import { startStoryJobs } from './story-queue';
import { cleanup, processAsset } from './processor';
export function startMedia(db: ReturnType<typeof database>, url: string, name = 'media') {
  const redis = new URL(url);
  const connection = {
    host: redis.hostname,
    port: Number(redis.port || 6379),
    username: decodeURIComponent(redis.username) || undefined,
    password: decodeURIComponent(redis.password) || undefined,
    db: Number(redis.pathname.slice(1) || 0),
    ...(redis.protocol === 'rediss:' ? { tls: {} } : {}),
  };
  const stories = name === 'media' ? startStoryJobs(db, connection) : undefined;
  const queue = new Queue(name, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: true,
      removeOnFail: 1000,
    },
  });
  const dead = new Queue(name + '-dead', { connection });
  const worker = new Worker(
    name,
    async (job) => {
      if (job.name === 'uploads.cleanup') return cleanup(db);
      if (
        job.name !== 'media.process-image' ||
        typeof job.data.id !== 'string' ||
        job.id !== job.data.id
      )
        throw Error('INVALID_INPUT');
      await processAsset(db, job.data.id);
    },
    { connection, concurrency: 2 },
  );
  const report = () => console.error('Media job unavailable');
  queue.on('error', report);
  dead.on('error', report);
  worker.on('error', report);
  worker.on('failed', (job) => {
    if (job && job.attemptsMade >= 3) {
      void (async () => {
        await dead.add(job.name, { id: job.id }, { jobId: job.id });
        if (job.name === 'media.process-image')
          await db.mediaAsset.updateMany({
            where: { id: job.data.id, state: 'UPLOADED' },
            data: { state: 'REVIEW_REQUIRED' },
          });
      })().catch(report);
    }
  });
  let nextCleanup = 0;
  async function poll() {
    if (Date.now() > nextCleanup) {
      await queue.add(
        'uploads.cleanup',
        {},
        { jobId: 'cleanup-' + Math.floor(Date.now() / 60000) },
      );
      nextCleanup = Date.now() + 60000;
    }
    const rows = await db.mediaAsset.findMany({
      where: { state: 'UPLOADED' },
      orderBy: { updatedAt: 'asc' },
      take: 50,
      select: { id: true },
    });
    channel('lamma.gauge').publish({ name: 'media_pending', value: rows.length });
    for (const row of rows) await queue.add('media.process-image', row, { jobId: row.id });
  }
  let running: Promise<void> | undefined;
  function tick() {
    running ??= poll()
      .catch(report)
      .finally(() => {
        running = undefined;
      });
  }
  const timer = setInterval(tick, 1000);
  tick();
  return {
    async close() {
      clearInterval(timer);
      await running;
      await stories?.close();
      await worker.close();
      await queue.close();
      await dead.close();
    },
  };
}
