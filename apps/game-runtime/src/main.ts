import { serve } from '@lamma/config/health';
import { environment } from '@lamma/config';
import { database } from '@lamma/database';
import { Redis } from './cache';
import { Runtime, commands } from './runtime';
const config = environment('game-runtime');
if (!config.REDIS_URL) throw Error('Cache URL required');
const db = database(),
  cache = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
const runtime = new Runtime(db, cache);
const inbox = commands(runtime);
await inbox.ready;
const server = serve('game-runtime');
let pending: Promise<void> | undefined;
function poll() {
  if (!pending)
    pending = runtime
      .scan()
      .catch(() => console.error('Game scheduling unavailable'))
      .finally(() => {
        pending = undefined;
      });
}
poll();
const timer = setInterval(poll, 200);
async function close() {
  clearInterval(timer);
  inbox.close();
  server.close();
  await pending;
  await runtime.close();
  cache.disconnect();
  await db.$disconnect();
}
process.once('SIGTERM', close);
process.once('SIGINT', close);
