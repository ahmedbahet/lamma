import { z } from 'zod';
export const events = {
  newLogin: 'auth.login.new',
  verificationUpdated: 'auth.verification.updated',
  foundationPing: 'foundation.ping',
  pageViewed: 'navigation.page_viewed',
} as const;
export const eventEnvelope = z.strictObject({
  eventId: z.uuidv7(),
  eventType: z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/),
  schemaVersion: z.int().positive(),
  occurredAt: z.iso.datetime(),
  correlationId: z.uuidv7(),
  aggregateId: z.uuidv7(),
  sequence: z.int().nonnegative().optional(),
  payload: z.json(),
});
export type EventEnvelope = z.infer<typeof eventEnvelope>;
export const verificationUpdated = eventEnvelope.extend({
  eventType: z.literal(events.verificationUpdated),
  schemaVersion: z.literal(1),
  payload: z.strictObject({ status: z.enum(['verified', 'expired']) }),
});
export const ping = eventEnvelope.extend({
  eventType: z.literal(events.foundationPing),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const pageView = z.strictObject({
  eventType: z.literal(events.pageViewed),
  page: z.enum(['home', 'games', 'discover', 'chats']),
});
