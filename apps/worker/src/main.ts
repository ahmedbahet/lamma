import { environment, featureEnabled, liveKitConfig } from '@lamma/config';
import { serve } from '@lamma/config/health';
import { database } from '@lamma/database';
import { startNotifications } from './notification-queue';
import { gameStream } from './game-stream';
import { startStream } from './stream';
import { startWorker } from './queue';
import { LiveKit } from '@lamma/livekit';
import { publishMediaControls } from '@lamma/livekit/control';
import { log } from '@lamma/observability';
import { maintainCalls } from '@lamma/api/calls';
import { releaseTimedRestrictions } from '@lamma/api/moderation-enforcement';
import { startPaymentReconciliation } from './payment-queue';
import { startSafetyBackfill } from './safety-backfill';
import { startPrivacyExports } from './privacy-export';
import { startPrivacyErasure } from './privacy-erasure';
const env = environment('worker');
if (!env.REDIS_QUEUE_URL || !env.DATABASE_URL) throw Error('Queue and database URLs are required');
const db = database(env.DATABASE_URL);
if (!env.REDIS_URL) throw Error('Cache URL required');
const games = gameStream(db, env.REDIS_URL);
const stream = startStream(db, env.REDIS_URL);
const notifications = startNotifications(db, env.REDIS_QUEUE_URL);
const service = startWorker(db, env.REDIS_QUEUE_URL);
const safetyBackfill = startSafetyBackfill(db);
const privacyExports = startPrivacyExports(db);
const privacyErasure = startPrivacyErasure(db, env.REDIS_URL);
const payments = featureEnabled('payments', env)
  ? await startPaymentReconciliation(db, env.REDIS_QUEUE_URL)
  : null;
const server = serve('worker');
const mediaConfig = liveKitConfig(env);
const media = mediaConfig ? new LiveKit(mediaConfig) : null;
let restrictionPoll: Promise<void> | undefined;
const restrictionTimer = setInterval(() => {
  restrictionPoll ??= releaseTimedRestrictions(db)
    .catch(() => log('worker_failed'))
    .finally(() => { restrictionPoll = undefined; });
}, 2000);
let mediaPoll: Promise<unknown> | undefined;
const mediaTimer =
  media &&
  setInterval(() => {
    mediaPoll ??= (featureEnabled('calls', env) ? maintainCalls(db) : Promise.resolve())
      .then(() => publishMediaControls(db, media))
      .catch(() => log('publish_failed'))
      .finally(() => {
        mediaPoll = undefined;
      });
  }, 2000);
async function shutdown() {
  server.close();
  if (mediaTimer) clearInterval(mediaTimer);
  clearInterval(restrictionTimer);
  await Promise.all([
    games.close(),
    stream.close(),
    service.close(),
    safetyBackfill.close(),
    privacyExports.close(),
    privacyErasure?.close(),
    notifications.close(),
    payments?.close(),
    mediaPoll,
    restrictionPoll,
  ]);
  await db.$disconnect();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
