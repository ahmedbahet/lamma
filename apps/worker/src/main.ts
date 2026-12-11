import { environment } from '@lamma/config';
import { serve } from '@lamma/config/health';
import { database } from '@lamma/database';
import { startWorker } from './queue';
const env = environment('worker');
if (!env.REDIS_QUEUE_URL || !env.DATABASE_URL) throw Error('Queue and database URLs are required');
const db = database(env.DATABASE_URL);
const service = startWorker(db, env.REDIS_QUEUE_URL);
const server = serve('worker');
async function shutdown() {
  server.close();
  await service.close();
  await db.$disconnect();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
