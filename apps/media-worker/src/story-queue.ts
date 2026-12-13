import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import type { database } from '@lamma/database';
import { expireStories, purgeStories } from './stories';

export function startStoryJobs(db: ReturnType<typeof database>, connection: ConnectionOptions) {
  const name = 'stories';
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
    async ({ name }) => {
      if (name === 'stories.expire') return expireStories(db);
      if (name === 'stories.purge') return purgeStories(db);
      throw Error('INVALID_INPUT');
    },
    { connection, concurrency: 1 },
  );
  const report = () => console.error('Story retention job unavailable');
  queue.on('error', report);
  dead.on('error', report);
  worker.on('error', report);
  worker.on('failed', (job) => {
    if (job && job.attemptsMade >= 3)
      void dead.add(job.name, { id: job.id }, { jobId: job.id?.replaceAll(':', '-') }).catch(report);
  });
  const schedule = () =>
    Promise.all(
      ['stories.expire', 'stories.purge'].map((job) =>
        queue.upsertJobScheduler(job, { every: 60000 }, { name: job, data: {} }),
      ),
    ).catch(report);
  let scheduling: ReturnType<typeof schedule> | undefined;
  const tick = () => {
    scheduling ??= schedule().finally(() => {
      scheduling = undefined;
    });
  };
  tick();
  const retry = setInterval(tick, 60000);
  return {
    async close() {
      clearInterval(retry);
      await scheduling;
      await worker.close();
      await queue.close();
      await dead.close();
    },
  };
}
