import { channel } from 'node:diagnostics_channel';
import {
  gameNotice,
  gameChannel,
  outgoingGameTypes,
  events,
  gameMetric,
} from '@lamma/event-contracts';
import type { database } from '@lamma/database';
import { Redis } from 'ioredis';
import { projectGameActivity } from './activity';
import { gameEvents } from '@lamma/event-contracts';
import { applyRankedResult } from '@lamma/api/competition-ratings';
import { applyTournamentResult } from '@lamma/api/competition-tournaments';
import { projectVerifiedReward } from '@lamma/api/economy-rewards';
import { projectSafetyReport } from './safety-report';
async function projectReward(...args: Parameters<typeof projectVerifiedReward>) {
  try {
    await projectVerifiedReward(...args);
  } catch (error) {
    channel('lamma.business').publish('reward_failure');
    throw error;
  }
}

export function gameStream(db: ReturnType<typeof database>, url: string, aggregateId?: string) {
  const redis = new Redis(url, { maxRetriesPerRequest: 1 });
  async function publish() {
    const rows = await db.outboxEvent.findMany({
      where: {
        publishedAt: null,
        eventType: {
          in: [
            ...outgoingGameTypes,
            events.gameMetric,
            events.publicGameRoomOpened,
            events.onboardingCompleted,
            events.safetyReportSubmitted,
          ],
        },
        aggregateId,
      },
      orderBy: { id: 'asc' },
      take: 100,
    });
    for (const { id, occurredAt, publishedAt, ...fields } of rows) {
      if (publishedAt) continue;
      if (fields.eventType === events.safetyReportSubmitted) {
        await db.$transaction(async (tx) => {
          await projectSafetyReport(tx, fields.payload);
          await tx.outboxEvent.updateMany({
            where: { id, publishedAt: null }, data: { publishedAt: new Date() },
          });
        });
        continue;
      }
      if (fields.eventType === events.onboardingCompleted) {
        await db.$transaction(async (tx) => {
          await projectReward(tx, {
            ...fields,
            sequence: fields.sequence ?? undefined,
            eventId: id,
            occurredAt: occurredAt.toISOString(),
          });
          await tx.outboxEvent.updateMany({
            where: { id, publishedAt: null },
            data: { publishedAt: new Date() },
          });
        });
        continue;
      }
      if (fields.eventType === events.gameMetric) {
        const { name } = gameMetric.parse(fields.payload);
        await db.$transaction([
          db.gameAnalytics.createMany({
            data: [{ eventId: id, name, roomId: fields.aggregateId, occurredAt }],
            skipDuplicates: true,
          }),
          db.outboxEvent.updateMany({
            where: { id, publishedAt: null },
            data: { publishedAt: new Date() },
          }),
        ]);
        continue;
      }
      if (fields.eventType === events.publicGameRoomOpened) {
        await db.$transaction(async (tx) => {
          await projectGameActivity(tx, fields.eventType, fields.aggregateId, occurredAt);
          await tx.outboxEvent.updateMany({
            where: { id, publishedAt: null },
            data: { publishedAt: new Date() },
          });
        });
        continue;
      }
      const message = gameNotice.parse({
        ...fields,
        sequence: fields.sequence ?? undefined,
        eventId: id,
        occurredAt: occurredAt.toISOString(),
      });
      await redis.publish(gameChannel, JSON.stringify(message));
      await db.$transaction(async (tx) => {
        if (message.eventType === gameEvents.finished) {
          await applyRankedResult(tx, message.aggregateId);
          await applyTournamentResult(tx, message.aggregateId);
          await projectReward(tx, message);
        }
        await projectGameActivity(tx, message.eventType, message.aggregateId, occurredAt);
        await tx.outboxEvent.updateMany({
          where: { id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
      });
    }
  }
  let pending: Promise<void> | undefined;
  const poll = () =>
    (pending ??= publish().finally(() => {
      pending = undefined;
    }));
  const timer = setInterval(
    () => void poll().catch(() => console.error('Game event delivery unavailable')),
    200,
  );
  return {
    poll,
    async close() {
      clearInterval(timer);
      await pending?.catch(() => {});
      redis.disconnect();
    },
  };
}
