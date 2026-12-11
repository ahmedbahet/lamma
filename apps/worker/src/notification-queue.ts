import { Queue, Worker } from 'bullmq';
import type { database } from '@lamma/database';
import { log } from '@lamma/observability';
import { options } from './publisher';
import { dispatch } from './notifications';
import { localProviders } from './providers';
export function startNotifications(
  db: ReturnType<typeof database>,
  url: string,
  providers = localProviders(),
  name = 'notifications',
  recipient?: string,
) {
  const redis = new URL(url);
  const connection = {
    host: redis.hostname,
    port: Number(redis.port || 6379),
    username: decodeURIComponent(redis.username) || undefined,
    password: decodeURIComponent(redis.password) || undefined,
    db: Number(redis.pathname.slice(1) || 0),
    ...(redis.protocol === 'rediss:' ? { tls: {} } : {}),
  };
  const queue = new Queue(name, {
    connection,
    defaultJobOptions: { ...options, removeOnComplete: true },
  });
  const dead = new Queue(name + '-dead', { connection });
  const worker = new Worker(
    name,
    async (job) => {
      try {
        await dispatch(db, job.data.id, providers);
      } catch {
        if (job.attemptsMade + 1 >= options.attempts) {
          await dead.add('failed', { id: job.data.id }, { jobId: job.data.id });
          await db.notificationDelivery.updateMany({
            where: { id: job.data.id, state: 'pending' },
            data: { state: 'failed' },
          });
        }
        throw Error('SEND_FAILED');
      }
    },
    { connection, concurrency: 4 },
  );
  const error = () => log('worker_failed');
  queue.on('error', error);
  dead.on('error', error);
  worker.on('error', error);
  let active: Promise<void> | undefined;
  async function poll() {
    const deliveries = await db.notificationDelivery.findMany({
      where: {
        state: 'pending',
        dueAt: { lte: new Date() },
        ...(recipient ? { notification: { userId: recipient } } : {}),
      },
      orderBy: { dueAt: 'asc' },
      take: 100,
      select: { id: true },
    });
    await queue.addBulk(
      deliveries.map(({ id }) => ({ name: 'send', data: { id }, opts: { jobId: id } })),
    );
  }
  const tick = () => {
    active ??= poll()
      .catch(error)
      .finally(() => {
        active = undefined;
      });
  };
  const timer = setInterval(tick, 500);
  tick();
  return {
    async close() {
      clearInterval(timer);
      await active;
      await worker.close();
      await Promise.all([queue.close(), dead.close()]);
    },
  };
}
