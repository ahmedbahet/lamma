import { z } from 'zod';
import { reportReason } from './reporting';
import { cosmeticCode } from './cosmetics';
import { coinPurchase } from './economy';
import { operation } from './profiles';
import { paginated, pageParameters, pageQuery } from './pagination';

export const chatId = z.uuidv7();
export const chatText = z.string().trim().min(1).max(4000);
export const messageSend = z
  .strictObject({
    clientId: chatId,
    text: chatText.optional(),
    replyToId: chatId.optional(),
    attachmentId: chatId.optional(),
    inviteRoomId: chatId.optional(),
  })
  .refine(
    (message) =>
      !!(message.text || message.attachmentId || message.inviteRoomId) &&
      !(message.attachmentId && message.inviteRoomId),
  );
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
export const chatEmoji = z.enum(['👍', '❤️', '😂', '😮', '😢', '🙌']);
export const interactiveMessage = z.enum(['gameInvitation', 'storyReply', 'virtualGift']);
export const invitationRoom = z.strictObject({ roomId: chatId });
export const forwardMessage = z.strictObject({ clientId: chatId, destinationId: chatId });
export const messageReportReason = reportReason;
export const messageReport = z.strictObject({ reason: messageReportReason });
export type MessageReportInput = z.infer<typeof messageReport>;
export const chatSearchQuery = z.strictObject({
  query: z.string().trim().min(1).max(100),
  before: z.int().min(1).max(2147483647).optional(),
});
export const chatSearchPage = z.strictObject({
  items: z.array(z.strictObject({ id: chatId, text: z.string(), createdAt: z.iso.datetime() })),
  nextBefore: z.int().positive().nullable(),
});
export const messageView = z.strictObject({
  id: chatId,
  sequence: z.int().positive(),
  senderId: chatId,
  senderName: z.string(),
  clientId: chatId.nullable(),
  text: z.string().nullable(),
  interactive: interactiveMessage.optional(),
  gift: z.strictObject({ code: cosmeticCode }).optional(),
  forwarded: z.literal(true).optional(),
  attachment: z
    .strictObject({
      id: chatId,
      video: z.boolean(),
      waveform: z.array(z.int().min(0).max(100)).length(32).optional(),
    })
    .optional(),
  replyToId: chatId.nullable(),
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  deleted: z.boolean(),
  pinned: z.boolean(),
  reactions: z.array(
    z.strictObject({ emoji: chatEmoji, count: z.int().positive(), mine: z.boolean() }),
  ),
  deliveredTo: z.int().nonnegative().nullable(),
  readBy: z.int().nonnegative().nullable(),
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
  avatarId: chatId.nullable(),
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
export const messageIntent = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('edit'), text: chatText }),
  z.strictObject({ action: z.literal('hide') }),
  z.strictObject({ action: z.literal('delete') }),
  z.strictObject({ action: z.literal('react'), emoji: chatEmoji.nullable() }),
  z.strictObject({ action: z.literal('pin'), pinned: z.boolean() }),
]);
export type MessageIntent = z.infer<typeof messageIntent>;
export const chatPreferenceIntent = z
  .strictObject({
    archived: z.boolean().optional(),
    shareReads: z.boolean().optional(),
    mute: z.union([z.literal('off'), z.literal('forever'), z.iso.datetime()]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export type ChatPreferenceIntent = z.infer<typeof chatPreferenceIntent>;
export const chatReceipt = z.strictObject({
  messageIds: z
    .array(chatId)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length),
  through: z.int().min(1).max(2147483647).optional(),
});
export type ChatReceipt = z.infer<typeof chatReceipt>;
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
  z.strictObject({ action: z.literal('avatar'), assetId: chatId.nullable() }),
  z.strictObject({ action: z.literal('add'), userId: chatId }),
  z.strictObject({ action: z.literal('remove'), userId: chatId }),
  z.strictObject({ action: z.literal('role'), userId: chatId, role: z.enum(['ADMIN', 'MEMBER']) }),
  z.strictObject({ action: z.literal('leave') }),
]);
export type GroupChatIntent = z.infer<typeof groupChatIntent>;
const id = { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(chatId) };
const messageId = { ...id, name: 'messageId' };
export const messagingPaths = {
  '/api/v1/chats/{id}/gifts': {
    post: { ...operation('sendCosmeticGift', messageAck, coinPurchase), parameters: [id] },
  },
  '/api/v1/chats/{id}/messages/{messageId}/report': {
    post: {
      ...operation('reportChatMessage', chatDone, messageReport),
      parameters: [id, messageId],
    },
  },
  '/api/v1/chats/{id}/search': {
    post: { ...operation('searchChatHistory', chatSearchPage, chatSearchQuery), parameters: [id] },
  },
  '/api/v1/chats/{id}/messages/{messageId}/forward': {
    post: {
      ...operation('forwardChatMessage', messageAck, forwardMessage),
      parameters: [id, messageId],
    },
  },
  '/api/v1/chats/{id}/messages/{messageId}/join': {
    post: {
      ...operation('joinChatInvitation', invitationRoom, z.strictObject({})),
      parameters: [id, messageId],
    },
  },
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
  '/api/v1/chats/{id}/preferences': {
    post: { ...operation('setChatPreferences', chatDone, chatPreferenceIntent), parameters: [id] },
  },
  '/api/v1/chats/{id}/receipts': {
    post: { ...operation('acknowledgeChatMessages', chatDone, chatReceipt), parameters: [id] },
  },
  '/api/v1/chats/{id}/messages/{messageId}': {
    post: {
      ...operation('changeChatMessage', chatDone, messageIntent),
      parameters: [id, messageId],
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
