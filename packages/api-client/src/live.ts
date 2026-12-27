import {
  callAction,
  callCard,
  callId,
  callKey,
  callPage,
  callStart,
  mediaCredentials,
  pageQuery,
  socialRoomAction,
  socialRoomActionResult,
  socialRoomActivityPage,
  socialRoomCreate,
  socialRoomDetail,
  socialRoomDone,
  socialRoomGameEntry,
  socialRoomId,
  socialRoomInvite,
  socialRoomKey,
  socialRoomPage,
  socialRoomReport,
  socialRoomQuality,
  type SocialRoomQuality,
  type CallAction,
  type CallStart,
  type SocialRoomAction,
  type SocialRoomCreate,
} from '@lamma/validation';
import { call } from './profiles';

function paging(cursor?: string, limit?: number) {
  const input = pageQuery.parse({ cursor, limit });
  const query = new URLSearchParams({ limit: String(input.limit) });
  if (input.cursor) query.set('cursor', input.cursor);
  return '?' + query;
}
const roomPath = (id: string) => 'social-rooms/' + socialRoomId.parse(id);
const callPath = (id: string) => 'calls/' + callId.parse(id);

export const liveRooms = {
  list: (filter: 'live' | 'scheduled' | 'history', cursor?: string) =>
    call('social-rooms' + (filter === 'live' ? '' : '/' + filter) + paging(cursor), socialRoomPage),
  create: (input: SocialRoomCreate) =>
    call('social-rooms', socialRoomKey, socialRoomCreate.parse(input)),
  detail: (id: string) => call(roomPath(id), socialRoomDetail),
  join: (id: string) => call(roomPath(id) + '/join', mediaCredentials, {}),
  quality: (input: SocialRoomQuality) =>
    call('social-rooms/quality', socialRoomDone, socialRoomQuality.parse(input)),
  register: (id: string) => call(roomPath(id) + '/register', socialRoomDone, {}),
  invite: (id: string, userId: string) =>
    call(roomPath(id) + '/invite', socialRoomDone, socialRoomInvite.parse({ userId })),
  report: (id: string, reason: string) =>
    call(roomPath(id) + '/report', socialRoomDone, socialRoomReport.parse({ reason })),
  act: (id: string, input: SocialRoomAction) =>
    call(roomPath(id) + '/actions', socialRoomActionResult, socialRoomAction.parse(input)),
  activity: (id: string, cursor?: string) =>
    call(roomPath(id) + '/activity' + paging(cursor), socialRoomActivityPage),
  joinGame: (id: string, activityId: string) =>
    call(
      roomPath(id) + '/games/join',
      socialRoomActionResult,
      socialRoomGameEntry.parse({ activityId }),
    ),
};

export const calls = {
  start: (input: CallStart) => call('calls', callKey, callStart.parse(input)),
  history: (cursor?: string) => call('calls/history' + paging(cursor), callPage),
  incoming: () => call('calls/incoming' + paging(undefined, 6), callPage),
  detail: (id: string) => call(callPath(id), callCard),
  act: (id: string, input: CallAction) =>
    call(callPath(id) + '/actions', callCard, callAction.parse(input)),
  token: (id: string) => call(callPath(id) + '/token', mediaCredentials, {}),
};
