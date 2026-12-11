import { z } from 'zod';
import { operation } from './profiles';
export const gameId = z.uuidv7();
const kind = z.enum(['PRIVATE_CASUAL', 'PUBLIC_CASUAL']);
const code = z.string().regex(/^[\w-]{32}$/);
export const roomSettings = z.strictObject({
  limit: z.int().min(1).max(100),
  rounds: z.int().min(1).max(100),
  timerMs: z.int().min(1000).max(3600000),
  categories: z.array(z.string().min(1).max(64)).max(30),
  difficulty: z.string().min(1).max(32),
  spectators: z.boolean(),
  chat: z.boolean(),
});
export const newRoom = z.strictObject({
  requestId: gameId,
  slug: z.string().min(1).max(80),
  version: z.string().min(1).max(32),
  kind,
  settings: roomSettings,
});
export const roomIntent = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('join'), code: code.optional() }),
  z.strictObject({ op: z.literal('ready'), ready: z.boolean() }),
  z.strictObject({ op: z.literal('kick'), memberId: gameId }),
  z.strictObject({ op: z.enum(['start', 'invite', 'revoke', 'leave', 'view']) }),
]);
export type CreateRoom = z.infer<typeof newRoom>;
export type RoomIntent = z.infer<typeof roomIntent>;
export const roomView = newRoom.omit({ requestId: true }).extend({
  roomId: gameId,
  phase: z.enum(['LOBBY', 'STARTED', 'CLOSED']),
  memberId: gameId,
  matchId: gameId.nullable(),
  code: code.optional(),
  members: z.array(z.strictObject({ id: gameId, host: z.boolean(), ready: z.boolean() })),
});
export const roomReply = z.union([roomView, z.strictObject({ left: z.literal(true) })]);
const parameters = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(gameId) }];
export const gamePaths = {
  '/api/v1/rooms': { post: operation('createRoom', roomView, newRoom) },
  '/api/v1/rooms/{id}': {
    get: { ...operation('room', roomView), parameters },
    post: { ...operation('roomAction', roomReply, roomIntent), parameters },
  },
};
