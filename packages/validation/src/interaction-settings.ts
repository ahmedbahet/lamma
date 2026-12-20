import { z } from 'zod';
import { operation } from './profiles';

const audience = z.enum(['ANYONE', 'FRIENDS', 'NONE']);
export const interactionSettings = z.strictObject({
  friendRequests: z.enum(['ANYONE', 'MUTUAL_FRIENDS', 'NONE']),
  messageRequests: z.enum(['ANYONE', 'FRIENDS']),
  incomingCalls: audience,
  roomInvitations: audience,
  shareReadReceipts: z.boolean(),
});
export type InteractionSettings = z.infer<typeof interactionSettings>;
export const interactionSettingsPatch = interactionSettings.partial().refine((data) => Object.keys(data).length > 0);
export const defaultInteractionSettings: InteractionSettings = {
  friendRequests: 'ANYONE', messageRequests: 'ANYONE', incomingCalls: 'ANYONE',
  roomInvitations: 'ANYONE', shareReadReceipts: true,
};
export const interactionSettingsPaths = {
  '/api/v1/settings/interactions': {
    get: operation('interactionSettings', interactionSettings),
    patch: operation('updateInteractionSettings', interactionSettings, interactionSettingsPatch),
  },
};
