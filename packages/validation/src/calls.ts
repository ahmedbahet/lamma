import { z } from 'zod';
import { empty, operation } from './profiles';
import { paginated, pageParameters } from './pagination';
import { mediaCredentials } from './social-rooms';

export const callId = z.uuidv7();
export const callMode = z.enum(['AUDIO', 'VIDEO']);
export const callState = z.enum(['RINGING', 'ACTIVE', 'DECLINED', 'MISSED', 'ENDED']);
export const callParticipantState = z.enum(['INVITED', 'ACCEPTED', 'DECLINED', 'MISSED', 'LEFT']);
export const callStart = z.strictObject({
  clientId: callId,
  mode: callMode,
  invitees: z
    .array(callId)
    .min(1)
    .max(7)
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate invitee'),
});
export const callAction = z.strictObject({ op: z.enum(['accept', 'decline', 'hangup']) });
export const callKey = z.strictObject({ id: callId });
export const callCard = z.strictObject({
  id: callId,
  initiatorId: callId,
  viewerId: callId,
  mode: callMode,
  state: callState,
  viewerState: callParticipantState,
  createdAt: z.iso.datetime(),
  ringUntil: z.iso.datetime(),
  connectedAt: z.iso.datetime().nullable(),
  endedAt: z.iso.datetime().nullable(),
  participants: z
    .array(
      z.strictObject({
        id: callId,
        displayName: z.string(),
        state: callParticipantState,
      }),
    )
    .max(8),
});
export const callPage = paginated(callCard);
export type CallStart = z.output<typeof callStart>;
export type CallAction = z.output<typeof callAction>;
const parameters = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(callId) }];

export const callPaths = {
  '/api/v1/calls': { post: operation('startCall', callKey, callStart) },
  '/api/v1/calls/history': {
    get: { ...operation('callHistory', callPage), parameters: pageParameters },
  },
  '/api/v1/calls/incoming': {
    get: { ...operation('incomingCalls', callPage), parameters: pageParameters },
  },
  '/api/v1/calls/{id}': { get: { ...operation('getCall', callCard), parameters } },
  '/api/v1/calls/{id}/actions': {
    post: { ...operation('callAction', callCard, callAction), parameters },
  },
  '/api/v1/calls/{id}/token': {
    post: { ...operation('callToken', mediaCredentials, empty), parameters },
  },
};
