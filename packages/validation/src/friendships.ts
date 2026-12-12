import { z } from 'zod';
import { operation } from './profiles';
import { paginated, pageParameters } from './pagination';
export const friendRequestCreate = z.strictObject({ requestId: z.uuidv7(), userId: z.uuidv7() });
export type FriendRequestCreate = z.infer<typeof friendRequestCreate>;
export const friendRequestAction = z.strictObject({
  action: z.enum(['accept', 'decline', 'cancel']),
});
export const friendRequestView = z.strictObject({
  id: z.uuidv7(),
  senderId: z.uuidv7(),
  recipientId: z.uuidv7(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED']),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  incoming: z.boolean(),
  peer: z.strictObject({ username: z.string(), displayName: z.string() }).optional(),
});
export const friendList = paginated(
  z.strictObject({
    userId: z.uuidv7(),
    createdAt: z.iso.datetime(),
    peer: z.strictObject({ username: z.string(), displayName: z.string() }).optional(),
  }),
);
export const requestList = paginated(friendRequestView);
export const friendRemoved = z.strictObject({ removed: z.literal(true) });
export const userBlocked = z.strictObject({ blocked: z.literal(true) });
export const blockList = paginated(z.strictObject({ userId: z.uuidv7() }));
export const userUnblocked = z.strictObject({ unblocked: z.literal(true) });
const pathId = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(z.uuidv7()) }];
export const friendPaths = {
  '/api/v1/friendships': {
    get: { ...operation('listFriends', friendList), parameters: pageParameters },
  },
  '/api/v1/friendships/requests': {
    get: { ...operation('listFriendRequests', requestList), parameters: pageParameters },
    post: operation('requestFriendship', friendRequestView, friendRequestCreate),
  },
  '/api/v1/friendships/requests/{id}': {
    post: {
      ...operation('respondFriendRequest', friendRequestView, friendRequestAction),
      parameters: pathId,
    },
  },
  '/api/v1/friendships/{id}/remove': {
    post: {
      ...operation(
        'removeFriend',
        z.strictObject({ removed: z.literal(true) }),
        z.strictObject({}),
      ),
      parameters: pathId,
    },
  },
  '/api/v1/friendships/blocks/{id}': {
    post: {
      ...operation('blockUser', z.strictObject({ blocked: z.literal(true) }), z.strictObject({})),
      parameters: pathId,
    },
  },
  '/api/v1/friendships/blocks': {
    get: { ...operation('listBlocks', blockList), parameters: pageParameters },
  },
  '/api/v1/friendships/blocks/{id}/remove': {
    post: { ...operation('unblockUser', userUnblocked, z.strictObject({})), parameters: pathId },
  },
};
