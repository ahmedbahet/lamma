import { z } from 'zod';
import { operation } from './profiles';
import { paginated, pageParameters, pageQuery } from './pagination';

export const chatId = z.uuidv7();
export const chatText = z.string().trim().min(1).max(4000);
export const messageSend = z.strictObject({
  clientId: chatId,
  text: chatText,
  replyToId: chatId.optional(),
});
export type MessageSend = z.infer<typeof messageSend>;
export const messageAck = z.strictObject({
  id: chatId,
  sequence: z.int().positive(),
  clientId: chatId,
});
export const messagePageQuery = z
  .strictObject({
    after: z.coerce.number().int().min(0).max(2147483647).optional(),
    before: z.coerce.number().int().min(1).max(2147483647).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(50),
  })
  .refine((q) => q.after === undefined || q.before === undefined);
export type MessagePageQuery = z.output<typeof messagePageQuery>;
export const messageView = z.strictObject({
  id: chatId,
  sequence: z.int().positive(),
  senderId: chatId,
  senderName: z.string(),
  clientId: chatId.nullable(),
  text: z.string().nullable(),
  replyToId: chatId.nullable(),
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  deleted: z.boolean(),
  pinned: z.boolean(),
});
export const messagePage = z.strictObject({
  items: z.array(messageView),
  cursor: z.int().nonnegative(),
  earlierCursor: z.int().positive().nullable(),
  hasMore: z.boolean(),
});
export type MessageView = z.infer<typeof messageView>;
export const chatAccess = z.enum(['OWNER', 'ADMIN', 'MEMBER']);
export const chatTab = z.enum(['all', 'friends', 'groups', 'requests']);
export const chatListQuery = pageQuery.extend({
  tab: chatTab.default('all'),
  archived: z.enum(['true', 'false']).default('false'),
});
export type ChatListQuery = z.infer<typeof chatListQuery>;
export const chatPerson = z.strictObject({ id: chatId, name: z.string(), username: z.string() });
export const chatSummary = z.strictObject({
  id: chatId,
  viewerId: chatId,
  kind: z.enum(['DIRECT', 'GROUP']),
  title: z.string(),
  peer: chatPerson.nullable(),
  role: chatAccess.nullable(),
  request: z.strictObject({ incoming: z.boolean() }).nullable(),
  archived: z.boolean(),
  muted: z.boolean(),
  shareReads: z.boolean(),
});
export const chatDetail = chatSummary.extend({
  members: z.array(chatPerson.extend({ role: chatAccess })),
  history: z.literal('current-members-since-join'),
});
export const chatList = paginated(chatSummary);
export const chatKey = z.strictObject({ id: chatId });
export const chatDone = z.strictObject({ ok: z.literal(true) });
export const messageRequestText = z.string().trim().min(1).max(500);
export const openDirectChat = z.strictObject({
  userId: chatId,
  initial: z.strictObject({ clientId: chatId, text: messageRequestText }).optional(),
});
export type OpenDirectChat = z.infer<typeof openDirectChat>;
export const messageRequestIntent = z.strictObject({
  action: z.enum(['accept', 'decline', 'block', 'report']),
});
export type MessageRequestIntent = z.infer<typeof messageRequestIntent>;
export const groupName = z.string().trim().min(1).max(100);
export const createGroupChat = z.strictObject({
  clientId: chatId,
  name: groupName,
  memberIds: z
    .array(chatId)
    .min(1)
    .max(99)
    .refine((ids) => new Set(ids).size === ids.length),
});
export type CreateGroupChat = z.infer<typeof createGroupChat>;
export const groupChatIntent = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('rename'), name: groupName }),
  z.strictObject({ action: z.literal('add'), userId: chatId }),
  z.strictObject({ action: z.literal('remove'), userId: chatId }),
  z.strictObject({ action: z.literal('role'), userId: chatId, role: z.enum(['ADMIN', 'MEMBER']) }),
  z.strictObject({ action: z.literal('leave') }),
]);
export type GroupChatIntent = z.infer<typeof groupChatIntent>;
const id = { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(chatId) };
export const messagingPaths = {
  '/api/v1/chats': {
    get: {
      ...operation('listChats', chatList),
      parameters: [
        ...pageParameters,
        { name: 'tab', in: 'query', schema: z.toJSONSchema(chatTab) },
        { name: 'archived', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
      ],
    },
  },
  '/api/v1/chats/direct': { post: operation('openDirectChat', chatKey, openDirectChat) },
  '/api/v1/chats/groups': { post: operation('createGroupChat', chatKey, createGroupChat) },
  '/api/v1/chats/{id}': {
    get: { ...operation('getChat', chatDetail), parameters: [id] },
  },
  '/api/v1/chats/{id}/group': {
    post: { ...operation('manageGroupChat', chatDone, groupChatIntent), parameters: [id] },
  },
  '/api/v1/chats/{id}/request': {
    post: {
      ...operation('respondToMessageRequest', chatDone, messageRequestIntent),
      parameters: [id],
    },
  },
  '/api/v1/chats/{id}/messages': {
    get: {
      ...operation('recoverChatMessages', messagePage),
      parameters: [
        id,
        { name: 'after', in: 'query', schema: { type: 'integer', minimum: 0 } },
        { name: 'before', in: 'query', schema: { type: 'integer', minimum: 1 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
      ],
    },
    post: { ...operation('sendChatMessage', messageAck, messageSend), parameters: [id] },
  },
};
