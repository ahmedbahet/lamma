import { z } from 'zod';
import { operation } from './profiles';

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
const id = { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(chatId) };
export const messagingPaths = {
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
