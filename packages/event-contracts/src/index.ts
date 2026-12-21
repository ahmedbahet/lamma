import { z } from 'zod';
export const streamChannel = 'lamma:stream:v1';
export const events = {
  gameMetric: 'analytics.game',
  publicGameRoomOpened: 'activity.public_game_room_opened',
  registered: 'auth.account.registered',
  onboardingCompleted: 'auth.onboarding.completed',
  presenceChanged: 'presence.changed',
  notificationCreated: 'notification.created',
  notificationRequested: 'notification.requested',
  datingMatchNoticeRequested: 'dating.match_notice.requested',
  chatChanged: 'chat.changed',
  mediaControlRequested: 'media.control.requested',
  roomActivitySubmit: 'room.activity.submit',
  roomActivityChanged: 'room.activity.changed',
  callChanged: 'call.changed',
  walletUpdated: 'wallet.updated',
  paymentReceiptRequested: 'payment.receipt.requested',
  objectiveClaimed: 'reward.objective.claimed',
  inventoryChanged: 'inventory.changed',
  safetyReportSubmitted: 'safety.report.submitted',
  chatTyping: 'chat.typing',
  newLogin: 'auth.login.new',
  verificationUpdated: 'auth.verification.updated',
  foundationPing: 'foundation.ping',
  pageViewed: 'navigation.page_viewed',
} as const;

const mediaRoomName = z.string().regex(/^(room|call)-[0-9a-f-]{36}$/);
export const mediaControl = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('close'), room: mediaRoomName }),
  z.strictObject({
    op: z.enum(['remove', 'mute', 'publishAudio']),
    room: mediaRoomName,
    identity: z.uuidv7(),
  }),
]);
export type MediaControl = z.infer<typeof mediaControl>;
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
export const datingMatchNoticeSource = z.strictObject({ matchId: z.uuidv7() });
export const safetyReportSource = z.strictObject({
  source: z.enum(['message', 'story', 'room', 'post', 'profile', 'account', 'photo', 'game_submission', 'game_visible']),
  sourceKey: z.string().min(1).max(100),
  reporterId: z.uuidv7().optional(),
  guestSeatId: z.uuidv7().optional(),
  subjectId: z.uuidv7(),
}).refine((v) => Boolean(v.reporterId) !== Boolean(v.guestSeatId) && (!v.guestSeatId || v.source === 'game_submission' || v.source === 'game_visible'));
export const onboardingCompleted = eventEnvelope.extend({
  eventType: z.literal(events.onboardingCompleted),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const roomReaction = z.enum(['❤️', '😂', '🔥', '👏']);
export const roomActivityContent = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('TEXT'), text: z.string().trim().min(1).max(500) }),
  z.strictObject({ kind: z.literal('REACTION'), reaction: roomReaction }),
  z.strictObject({ kind: z.literal('GAME_INVITE'), gameRoomId: z.uuidv7() }),
]);
export const roomActivitySubmit = z.strictObject({
  roomId: z.uuidv7(),
  clientId: z.uuidv7(),
  content: roomActivityContent,
});
export type RoomActivityIntent = z.output<typeof roomActivitySubmit>;
export const roomActivityChanged = eventEnvelope.extend({
  eventType: z.literal(events.roomActivityChanged),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const roomActivityAck = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), id: z.uuidv7() }),
  z.strictObject({
    ok: z.literal(false),
    code: z.enum(['INVALID_INPUT', 'DENIED', 'RATE_LIMITED', 'UNAVAILABLE']),
  }),
]);
export const gameChannel = 'lamma:game:events';
export const gameMetrics = {
  opened: 'invite_opened',
  joined: 'game_joined',
  warmup: 'warmup_answered',
  completed: 'game_completed',
  shared: 'challenge_shared',
  created: 'game_room_created',
} as const;
export const gameMetric = z.strictObject({ name: z.enum(gameMetrics) });
export const commandChannel = 'lamma:game:commands';
export const gameEvents = {
  ready: 'game.player.ready',
  joined: 'game.player.joined',
  left: 'game.player.left',
  started: 'game.round.started',
  submit: 'game.action.submit',
  accepted: 'game.action.accepted',
  updated: 'game.state.updated',
  ended: 'game.round.ended',
  finished: 'game.finished',
  reconnect: 'game.reconnect',
  reportStatusRequest: 'game.report.status.request',
  reportStatus: 'game.report.status',
} as const;
export const outgoingGameTypes = [
  gameEvents.joined,
  gameEvents.left,
  gameEvents.started,
  gameEvents.accepted,
  gameEvents.updated,
  gameEvents.ended,
  gameEvents.finished,
] as const;
export const gameNotice = eventEnvelope.extend({
  eventType: z.enum(outgoingGameTypes),
  schemaVersion: z.literal(1),
  payload: z.strictObject({
    scope: z.enum(['room', 'match']),
    memberId: z.uuidv7().optional(),
    actionId: z.uuidv7().optional(),
    stateVersion: z.int().nonnegative().optional(),
  }),
});
export type GameNotice = z.infer<typeof gameNotice>;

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
export const categories = [
  'social',
  'messaging',
  'games',
  'dating',
  'rooms',
  'rewards',
  'communities',
  'security',
  'system',
] as const;
export const notificationRequest = eventEnvelope.extend({
  eventType: z.literal(events.notificationRequested),
  schemaVersion: z.literal(1),
  payload: z.strictObject({
    category: z.enum(categories),
    actorId: z.uuidv7().optional(),
    conversationId: z.uuidv7().optional(),
    expiresAt: z.iso.datetime(),
  }),
});
export const notificationCreated = eventEnvelope.extend({
  eventType: z.literal(events.notificationCreated),
  schemaVersion: z.literal(1),
  payload: z.strictObject({ id: z.uuidv7() }),
});
export const chatChanged = eventEnvelope.extend({
  eventType: z.literal(events.chatChanged),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const chatChangeSource = z.strictObject({
  conversationId: z.uuidv7(),
  actorId: z.uuidv7(),
  sequence: z.int().positive().optional(),
});
export const chatTypingIntent = z.strictObject({ conversationId: z.uuidv7() });
export const chatTyping = eventEnvelope.extend({
  eventType: z.literal(events.chatTyping),
  schemaVersion: z.literal(1),
  payload: z.strictObject({ userId: z.uuidv7(), expiresAt: z.iso.datetime() }),
});
export const callChanged = eventEnvelope.extend({
  eventType: z.literal(events.callChanged),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const walletUpdated = eventEnvelope.extend({
  eventType: z.literal(events.walletUpdated),
  schemaVersion: z.literal(1),
  payload: z.strictObject({}),
});
export const durableEvent = z.discriminatedUnion('eventType', [
  eventEnvelope.extend({
    eventType: z.literal(events.inventoryChanged),
    schemaVersion: z.literal(1),
    payload: z.strictObject({}),
    sequence: z.int().positive(),
  }),
  eventEnvelope.extend({
    eventType: z.literal(events.objectiveClaimed),
    schemaVersion: z.literal(1),
    payload: z.strictObject({}),
    sequence: z.int().positive(),
  }),
  walletUpdated.extend({ sequence: z.int().positive() }),
  loginEvent.extend({ sequence: z.int().positive() }),
  notificationCreated.extend({ sequence: z.int().positive() }),
  chatChanged.extend({ sequence: z.int().positive() }),
  callChanged.extend({ sequence: z.int().positive() }),
]);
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
