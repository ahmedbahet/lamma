import { environment } from '@lamma/config';
import { serve } from '@lamma/config/health';
import { database } from '@lamma/database';
import { startNotifications } from './notification-queue';
import { gameStream } from './game-stream';
import { startStream } from './stream';
import { startWorker } from './queue';
const env = environment('worker');
if (!env.REDIS_QUEUE_URL || !env.DATABASE_URL) throw Error('Queue and database URLs are required');
const db = database(env.DATABASE_URL);
if (!env.REDIS_URL) throw Error('Cache URL required');
const games = gameStream(db, env.REDIS_URL);
const stream = startStream(db, env.REDIS_URL);
const notifications = startNotifications(db, env.REDIS_QUEUE_URL);
const service = startWorker(db, env.REDIS_QUEUE_URL);
const server = serve('worker');
async function shutdown() {
  server.close();
  await Promise.all([games.close(), stream.close(), service.close(), notifications.close()]);
  await db.$disconnect();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
