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
const id = { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(chatId) };
export const messagingPaths = {
  '/api/v1/chats/{id}/messages': {
    post: { ...operation('sendChatMessage', messageAck, messageSend), parameters: [id] },
  },
};
