import { Queue, Worker } from 'bullmq';
import { deliverMockReceipts, reconcileMockPayments } from '@lamma/api/payments';
import type { database } from '@lamma/database';
import { log } from '@lamma/observability';
import { options } from './publisher';

export async function startPaymentReconciliation(db: ReturnType<typeof database>, url: string) {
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
  const name = 'payments';
  const queue = new Queue(name, { connection });
  const dead = new Queue(name + '-dead', { connection });
  const worker = new Worker(
    name,
    (job) => (job.name === 'receipts' ? deliverMockReceipts(db) : reconcileMockPayments(db)),
    { connection },
  );
  const onError = () => log('worker_failed');
  queue.on('error', onError);
  dead.on('error', onError);
  worker.on('error', onError);
  worker.on('failed', (job) => {
    if (job?.id && job.attemptsMade >= options.attempts) {
      void dead.add(job.name, {}, { jobId: job.id.replaceAll(':', '-') }).catch(onError);
    }
  });
  await queue.upsertJobScheduler(
    'reconcile',
    { every: 30_000 },
    { name: 'reconcile', opts: options },
  );
  await queue.upsertJobScheduler('receipts', { every: 5_000 }, { name: 'receipts', opts: options });
  return {
    async close() {
      await worker.close();
      await Promise.all([queue.close(), dead.close()]);
    },
  };
}
