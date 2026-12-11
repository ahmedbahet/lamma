import { serve } from '@lamma/config/health';
import { environment } from '@lamma/config';
import { database } from '@lamma/database';
import { attach } from './gateway';
const config = environment('realtime');
if (!config.REDIS_URL) throw Error('Cache URL required');
const db = database();
const gateway = attach(serve('realtime'), db, config.REDIS_URL);
async function shutdown() {
  await gateway.close();
  await db.$disconnect();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
