import { environment } from '@lamma/config';
import { serve } from '@lamma/config/health';
import { database } from '@lamma/database';
import { startMedia } from './queue';
const env = environment('media-worker');
if (!env.REDIS_QUEUE_URL) throw Error('Queue URL required');
const db = database();
const runtime = startMedia(db, env.REDIS_QUEUE_URL);
const server = serve('media-worker');
async function shutdown() {
  server.close();
  await runtime.close();
  await db.$disconnect();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
