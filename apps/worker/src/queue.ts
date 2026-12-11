import { Queue, Worker } from 'bullmq';
import { database } from '@lamma/database';
import { log } from '@lamma/observability';
import { events } from '@lamma/event-contracts';
import { deliver, options, publishBatch } from './publisher';

export function startWorker(
  db: ReturnType<typeof database>,
  url: string,
  queueName = 'foundation',
  handler = deliver,
) {
  const redis = new URL(url);
  const connection = {
    host: redis.hostname,
    port: Number(redis.port || 6379),
    username: decodeURIComponent(redis.username) || undefined,
    password: decodeURIComponent(redis.password) || undefined,
    db: Number(redis.pathname.slice(1) || 0),
    ...(redis.protocol === 'rediss:' ? { tls: {} } : {}),
    connectTimeout: 5000,
  };
  const queue = new Queue(queueName, { connection, defaultJobOptions: options });
  const dead = new Queue(queueName + '-dead', { connection });
  const worker = new Worker(queueName, (job) => handler(db, job.data), {
    connection,
    concurrency: 4,
  });
  const onError = () => log('worker_failed');
  queue.on('error', onError);
  dead.on('error', onError);
  worker.on('error', onError);
  worker.on('failed', (job) => {
    if (!job) return;
    log('job_failed', { eventId: job.id, attempt: job.attemptsMade });
    if (job.attemptsMade >= options.attempts) {
      void dead
        .add(events.foundationPing, { eventId: job.id }, { jobId: job.id })
        .catch(() => log('worker_failed'));
    }
  });
  let after: string | undefined;
  let running: Promise<void> | undefined;
  function poll() {
    if (running) return running;
    running = publishBatch(
      db,
      (event) => queue.add(event.eventType, event, { jobId: event.eventId }),
      after,
    )
      .then((next) => {
        after = next;
      })
      .finally(() => {
        running = undefined;
      });
    return running;
  }
  const tick = () => void poll().catch(() => log('publish_failed'));
  const timer = setInterval(tick, 1000);
  tick();
  return {
    poll,
    queue,
    dead,
    worker,
    async close() {
      clearInterval(timer);
      await running?.catch(() => {});
      await worker.close();
      await Promise.all([queue.close(), dead.close()]);
    },
  };
}
