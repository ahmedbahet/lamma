import { z } from 'zod';
export const streamChannel = 'lamma:stream:v1';
export const events = {
  presenceChanged: 'presence.changed',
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
export const presenceChanged = eventEnvelope.extend({
  eventType: z.literal(events.presenceChanged),
  schemaVersion: z.literal(1),
  payload: z.strictObject({ online: z.boolean() }),
});
export const loginEvent = eventEnvelope.extend({
  eventType: z.literal(events.newLogin),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const durableEvent = loginEvent.extend({ sequence: z.int().positive() });
export type DurableEvent = z.infer<typeof durableEvent>;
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
