import { z } from 'zod';
import { reportReason } from './reporting';
import { pageParameters, paginated } from './pagination';
import { empty, operation } from './profiles';
import { newRoom } from './games';
import { roomReaction } from '@lamma/event-contracts';

export const socialRoomId = z.uuidv7();
export const socialRoomKind = z.enum([
  'PUBLIC',
  'FRIENDS',
  'PRIVATE',
  'COMMUNITY',
  'UNIVERSITY',
  'GAME',
  'DISCUSSION',
  'SCHEDULED',
  'SPEED_DATING',
]);
export const socialRoomRole = z.enum(['HOST', 'CO_HOST', 'MODERATOR', 'SPEAKER', 'LISTENER']);
export type SocialRoomRole = z.infer<typeof socialRoomRole>;
export const socialRoomCreate = z
  .strictObject({
    clientId: socialRoomId,
    kind: socialRoomKind,
    title: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500),
    language: z.enum(['ar-EG', 'en']),
    communityId: socialRoomId.optional(),
    startsAt: z.iso.datetime().optional(),
  })
  .superRefine((room, ctx) => {
    if (['COMMUNITY', 'UNIVERSITY'].includes(room.kind) !== Boolean(room.communityId)) {
      ctx.addIssue({ code: 'custom', path: ['communityId'], message: 'Invalid community' });
    }
    if ((room.kind === 'SCHEDULED') !== Boolean(room.startsAt)) {
      ctx.addIssue({ code: 'custom', path: ['startsAt'], message: 'Invalid schedule' });
    }
  });
export type SocialRoomCreate = z.output<typeof socialRoomCreate>;

export const socialRoomMember = z.strictObject({
  id: socialRoomId,
  displayName: z.string(),
  role: socialRoomRole,
});
export const socialRoomCard = z.strictObject({
  id: socialRoomId,
  title: z.string(),
  description: z.string(),
  kind: socialRoomKind,
  language: z.string(),
  owner: socialRoomMember,
  locked: z.boolean(),
  chatEnabled: z.boolean(),
  startsAt: z.iso.datetime().nullable(),
  endedAt: z.iso.datetime().nullable(),
  listeners: z.int().nonnegative(),
  speakers: z.int().nonnegative(),
  maxListeners: z.int().positive(),
  maxSpeakers: z.int().positive(),
  registered: z.boolean(),
  joined: z.boolean(),
  role: socialRoomRole.nullable(),
});
export const socialRoomDetail = socialRoomCard.extend({
  members: z.array(socialRoomMember),
  requests: z.array(socialRoomMember),
});
export const socialRoomPage = paginated(socialRoomCard);
export const socialRoomKey = z.strictObject({ id: socialRoomId });
const participants = z.int().min(1).max(112); // 100 listeners and 12 speakers
export const socialRoomQuality = z.union([
  z.strictObject({ roomId: socialRoomId, participants }),
  z.strictObject({
    roomId: socialRoomId,
    participants: participants.optional(),
    peakJitterMs: z.int().min(0).max(10000),
    lossBps: z.int().min(0).max(10000),
    rttMs: z.int().min(1).max(10000).optional(),
  }),
]);
export type SocialRoomQuality = z.infer<typeof socialRoomQuality>;
export const socialRoomDone = z.strictObject({ ok: z.literal(true) });
export const mediaCredentials = z.strictObject({
  url: z.url({ protocol: /^wss?$/ }),
  token: z.string().min(1),
});
export const socialRoomInvite = z.strictObject({ userId: socialRoomId });
export const socialRoomReport = z.strictObject({
  reason: reportReason,
});
export const socialRoomAction = z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['requestSpeaker', 'cancelSpeaker', 'leave', 'end']) }),
  z.strictObject({
    op: z.enum(['approve', 'mute', 'remove', 'ban', 'transfer']),
    userId: socialRoomId,
  }),
  z.strictObject({
    op: z.literal('role'),
    userId: socialRoomId,
    role: socialRoomRole.exclude(['HOST']),
  }),
  z.strictObject({ op: z.enum(['lock', 'chat']), enabled: z.boolean() }),
  z.strictObject({
    op: z.literal('game'),
    game: newRoom.extend({ kind: z.literal('PRIVATE_CASUAL') }),
  }),
]);
export type SocialRoomAction = z.output<typeof socialRoomAction>;
export const socialRoomActionResult = socialRoomDone.extend({
  gameRoomId: socialRoomId.optional(),
});
const activityAuthor = z.strictObject({ id: socialRoomId, displayName: z.string() });
const activityBase = { id: socialRoomId, createdAt: z.iso.datetime(), author: activityAuthor };
export const socialRoomActivity = z.discriminatedUnion('kind', [
  z.strictObject({ ...activityBase, kind: z.literal('TEXT'), text: z.string() }),
  z.strictObject({ ...activityBase, kind: z.literal('REACTION'), reaction: roomReaction }),
  z.strictObject({ ...activityBase, kind: z.literal('GAME_INVITE') }),
]);
export const socialRoomActivityPage = paginated(socialRoomActivity);
export const socialRoomGameEntry = z.strictObject({ activityId: socialRoomId });
export const socialRoomIdParam = [
  { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(socialRoomId) },
];
export const socialRoomPaths = {
  '/api/v1/social-rooms': {
    get: { ...operation('listSocialRooms', socialRoomPage), parameters: pageParameters },
    post: operation('createSocialRoom', socialRoomKey, socialRoomCreate),
  },
  '/api/v1/social-rooms/scheduled': {
    get: { ...operation('scheduledSocialRooms', socialRoomPage), parameters: pageParameters },
  },
  '/api/v1/social-rooms/history': {
    get: { ...operation('socialRoomHistory', socialRoomPage), parameters: pageParameters },
  },
  '/api/v1/social-rooms/{id}': {
    get: { ...operation('getSocialRoom', socialRoomDetail), parameters: socialRoomIdParam },
  },
  '/api/v1/social-rooms/{id}/join': {
    post: {
      ...operation('joinSocialRoom', mediaCredentials, empty),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/social-rooms/{id}/register': {
    post: {
      ...operation('registerSocialRoom', socialRoomDone, empty),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/social-rooms/{id}/invite': {
    post: {
      ...operation('inviteSocialRoom', socialRoomDone, socialRoomInvite),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/social-rooms/quality': {
    post: operation('reportSocialRoomQuality', socialRoomDone, socialRoomQuality),
  },
  '/api/v1/social-rooms/{id}/report': {
    post: {
      ...operation('reportSocialRoom', socialRoomDone, socialRoomReport),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/social-rooms/{id}/actions': {
    post: {
      ...operation('socialRoomAction', socialRoomActionResult, socialRoomAction),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/social-rooms/{id}/activity': {
    get: {
      ...operation('socialRoomActivity', socialRoomActivityPage),
      parameters: [...socialRoomIdParam, ...pageParameters],
    },
  },
  '/api/v1/social-rooms/{id}/games/join': {
    post: {
      ...operation('joinSocialRoomGame', socialRoomActionResult, socialRoomGameEntry),
      parameters: socialRoomIdParam,
    },
  },
};
