import { z } from 'zod';
import { operation } from './profiles';
import { paginated, pageParameters } from './pagination';
const id = z.uuidv7();
const text = z.string().trim();
export const communityCreate = z.strictObject({
  requestId: id,
  name: text.min(1).max(100),
  description: text.max(1000),
  category: text.max(80),
  language: text.max(80),
  rules: text.max(2000),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  imageId: id.nullable(),
  coverId: id.nullable(),
});
export type CommunityCreate = z.infer<typeof communityCreate>;
export const communityIntent = z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['join', 'leave']) }),
  z.strictObject({ op: z.enum(['acceptRequest', 'declineRequest', 'ban', 'unban']), userId: id }),
  z.strictObject({
    op: z.literal('role'),
    userId: id,
    role: z.enum(['ADMIN', 'MODERATOR', 'MEMBER']),
  }),
  z.strictObject({ op: z.literal('invite'), userId: id, requestId: id }),
  z.strictObject({ op: z.literal('acceptInvite'), inviteId: id }),
]);
export type CommunityIntent = z.infer<typeof communityIntent>;
export const communityPostCreate = z.discriminatedUnion('kind', [
  z.strictObject({ requestId: id, kind: z.literal('TEXT'), text: text.min(1).max(4000) }),
  z.strictObject({ requestId: id, kind: z.literal('PHOTO'), text: text.max(4000), assetId: id }),
  z.strictObject({
    requestId: id,
    kind: z.literal('POLL'),
    text: text.min(1).max(4000),
    options: z.array(text.min(1).max(120)).min(2).max(10),
  }),
  z.strictObject({
    requestId: id,
    kind: z.literal('GAME_INVITE'),
    text: text.max(4000),
    roomId: id,
    code: z.string().regex(/^[\w-]{32}$/),
  }),
]);
export type CommunityPostCreate = z.infer<typeof communityPostCreate>;
export const communityInteraction = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('comment'), requestId: id, text: text.min(1).max(2000) }),
  z.strictObject({ op: z.literal('react'), reaction: z.enum(['like', 'love', 'laugh']) }),
  z.strictObject({ op: z.literal('vote'), option: z.number().int().min(0).max(9) }),
  z.strictObject({ op: z.literal('report'), requestId: id, reason: text.min(1).max(500) }),
  z.strictObject({ op: z.literal('remove') }),
  z.strictObject({ op: z.literal('resolveReport'), reportId: id }),
]);
export type CommunityInteraction = z.infer<typeof communityInteraction>;
const community = z.strictObject({
  id,
  creatorId: id,
  name: z.string(),
  description: z.string(),
  category: z.string(),
  language: z.string(),
  rules: z.string(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  imageId: id.nullable(),
  coverId: id.nullable(),
  role: z.enum(['OWNER', 'ADMIN', 'MODERATOR', 'MEMBER']).nullable(),
});
const post = z.strictObject({
  id,
  authorId: id,
  kind: z.enum(['TEXT', 'PHOTO', 'POLL', 'GAME_INVITE']),
  text: z.string(),
  payload: z.json(),
  createdAt: z.iso.datetime(),
});
export const communityView = community;
export const communityList = paginated(community);
export const communityPosts = paginated(post);
export const communityResult = z.strictObject({
  ok: z.literal(true),
  id: id.optional(),
  status: z.string().optional(),
});
export const communityPostDetails = z.strictObject({
  comments: paginated(
    z.strictObject({ id, authorId: id, text: z.string(), createdAt: z.iso.datetime() }),
  ),
  reactions: z.array(
    z.strictObject({ reaction: z.string(), count: z.number().int().nonnegative() }),
  ),
  votes: z.array(
    z.strictObject({ option: z.number().int(), count: z.number().int().nonnegative() }),
  ),
});
export const communityRequestList = paginated(z.strictObject({ userId: id }));
export const communityInviteList = paginated(z.strictObject({ id, communityId: id, senderId: id }));
export const communityReportList = paginated(
  z.strictObject({ id, postId: id, reason: z.string() }),
);
export const communityMemberList = paginated(
  z.strictObject({ userId: id, role: z.enum(['OWNER', 'ADMIN', 'MODERATOR', 'MEMBER']) }),
);
export const communityBanList = paginated(z.strictObject({ userId: id }));
const pathId = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(id) }];
export const communityPaths = {
  '/api/v1/communities': {
    get: { ...operation('listCommunities', communityList), parameters: pageParameters },
    post: operation('createCommunity', communityView, communityCreate),
  },
  '/api/v1/communities/{id}': {
    get: { ...operation('getCommunity', communityView), parameters: pathId },
    post: { ...operation('communityAction', communityResult, communityIntent), parameters: pathId },
  },
  '/api/v1/communities/{id}/posts': {
    get: {
      ...operation('communityPosts', communityPosts),
      parameters: [...pathId, ...pageParameters],
    },
    post: {
      ...operation('createCommunityPost', communityResult, communityPostCreate),
      parameters: pathId,
    },
  },
  '/api/v1/communities/posts/{id}': {
    get: {
      ...operation('communityPostDetails', communityPostDetails),
      parameters: [...pathId, ...pageParameters],
    },
    post: {
      ...operation('interactCommunityPost', communityResult, communityInteraction),
      parameters: pathId,
    },
  },
  '/api/v1/communities/{id}/requests': {
    get: {
      ...operation('communityRequests', communityRequestList),
      parameters: [...pathId, ...pageParameters],
    },
  },
  '/api/v1/communities/{id}/reports': {
    get: {
      ...operation('communityReports', communityReportList),
      parameters: [...pathId, ...pageParameters],
    },
  },
  '/api/v1/communities/{id}/members': {
    get: {
      ...operation('communityMembers', communityMemberList),
      parameters: [...pathId, ...pageParameters],
    },
  },
  '/api/v1/communities/{id}/bans': {
    get: {
      ...operation('communityBans', communityBanList),
      parameters: [...pathId, ...pageParameters],
    },
  },
  '/api/v1/communities/invites': {
    get: { ...operation('communityInvites', communityInviteList), parameters: pageParameters },
  },
};
