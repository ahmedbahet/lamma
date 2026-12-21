import {staffPaths} from './staff';
import { competitionPaths } from './competition';
export * from './reporting';
import { moderationPaths } from './moderation';
export * from './moderation';
import { supportPaths } from './support';
export * from './support';
import { interactionSettingsPaths } from './interaction-settings';
export * from './interaction-settings';
import { privacyRightsPaths } from './privacy-rights';
export * from './privacy-rights';
import { paymentPaths } from './payments';
import { datingPaths } from './dating';
export * from './dating';
export * from './competition';
import { battlePaths } from './battles';
export * from './battles';
import { tournamentPaths } from './tournaments';
export * from './tournaments';
import { gamePaths } from './games';
import { friendPaths } from './friendships';
import { discoveryPaths } from './discovery';
import { communityPaths } from './communities';
import { searchPaths } from './search';
import { messagingPaths } from './messaging';
export * from './messaging';
export * from './pagination';
export * from './search';
export * from './communities';
export * from './discovery';
export * from './friendships';
export * from './games';
export * from './questions';
import { notificationPaths } from './notifications';
export * from './notifications';
import { streamPaths } from './stream';
export * from './stream';
import { galleryPaths } from './gallery';
export * from './gallery';
import { mediaPaths, deliveryPaths } from './media';
export * from './media';
import { profilePaths } from './profiles';
export * from './profiles';
import { z } from 'zod';
import { authPaths } from './auth';
export * from './auth';
export const healthResponse = z.strictObject({
  status: z.literal('ok'),
  service: z.string().min(1),
});
export const apiError = z.strictObject({
  requestId: z.uuidv7(),
  error: z.strictObject({
    code: z.string().regex(/^[A-Z][A-Z_0-9]*$/),
    messageKey: z.string().min(1),
  }),
});
export function success<T extends z.ZodType>(data: T) {
  return z.strictObject({ data, requestId: z.uuidv7() });
}
import { storyPaths } from './stories';
export * from './stories';
import { homePaths } from './home';
export * from './home';
import { socialRoomPaths } from './social-rooms';
export * from './social-rooms';
import { callPaths } from './calls';
export * from './calls';
import { economyPaths } from './economy';
export * from './economy';
export * from './payments';
export * from './cosmetics';
export const openApi = {
  openapi: '3.1.0',
  info: { title: 'Lamma', version: '1.0.0' },
  paths: {
    ...moderationPaths,
    ...staffPaths,
    ...supportPaths,
    ...interactionSettingsPaths,
    ...privacyRightsPaths,
    ...friendPaths,
    ...discoveryPaths,
    ...communityPaths,
    ...searchPaths,
    ...messagingPaths,
    ...gamePaths,
    ...competitionPaths,
    ...battlePaths,
    ...tournamentPaths,
    ...notificationPaths,
    ...streamPaths,
    ...authPaths,
    ...profilePaths,
    ...mediaPaths,
    ...galleryPaths,
    ...deliveryPaths,
    ...storyPaths,
    ...homePaths,
    ...socialRoomPaths,
    ...callPaths,
    ...economyPaths,
    ...paymentPaths,
    ...datingPaths,
    '/health': {
      get: {
        operationId: 'health',
        responses: {
          200: {
            description: 'Healthy',
            content: { 'application/json': { schema: z.toJSONSchema(healthResponse) } },
          },
        },
      },
    },
  },
};
export * from './staff';
