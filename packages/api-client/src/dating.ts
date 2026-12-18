import {
  blindDateInput,
  blindDateView,
  compatibilityInput,
  compatibilityQuestionnaire,
  datingAccepted,
  datingChatConsent,
  datingChatInput,
  datingChatReport,
  datingChatView,
  datingConsent,
  datingCrushInput,
  datingCrushSlots,
  datingDiscovery,
  datingEnrollment,
  datingInteractionInput,
  datingMatchList,
  datingPreferencesInput,
  datingProfileInput,
  datingRoomAction,
  datingRoomCreate,
  mediaCredentials,
  messageAck,
  socialRoomDetail,
  socialRoomKey,
  socialRoomPage,
  socialRoomReport,
  type BlindDateInput,
  type CompatibilityInput,
  type DatingChatInput,
  type DatingChatReport,
  type DatingConsent,
  type DatingCrushInput,
  type DatingInteractionInput,
  type DatingPreferencesInput,
  type DatingProfileInput,
  type DatingRoomCreateInput,
  type SocialRoomAction,
} from '@lamma/validation';
import { call } from './profiles';

const cursorQuery = (cursor?: string) => (cursor ? '?' + new URLSearchParams({ cursor }) : '');
const matchChat = (id: string) => 'dating/matches/' + encodeURIComponent(id) + '/chat';
const roomPath = (id: string) => 'dating/rooms/' + encodeURIComponent(id);

export const dating = {
  enrollment: () => call('dating/enrollment', datingEnrollment),
  assure: () => call('dating/assurance/mock', datingEnrollment, { syntheticAccount: true }),
  consent: (input: DatingConsent) =>
    call('dating/enrollment', datingEnrollment, datingConsent.parse(input), 'PUT'),
  profile: () => call('dating/profile', datingProfileInput.nullable()),
  saveProfile: (input: DatingProfileInput) =>
    call('dating/profile', datingProfileInput, datingProfileInput.parse(input), 'PUT'),
  preferences: () => call('dating/preferences', datingPreferencesInput.nullable()),
  savePreferences: (input: DatingPreferencesInput) =>
    call('dating/preferences', datingPreferencesInput, datingPreferencesInput.parse(input), 'PUT'),
  discover: () => call('dating/discover?limit=1', datingDiscovery),
  interact: (input: DatingInteractionInput) =>
    call('dating/interactions', datingAccepted, datingInteractionInput.parse(input)),
  crushes: () => call('dating/crushes', datingCrushSlots),
  crush: (input: DatingCrushInput) =>
    call('dating/crushes', datingAccepted, datingCrushInput.parse(input), 'PUT'),
  matches: (kind: 'likes' | 'matches', cursor?: string) =>
    call('dating/' + kind + cursorQuery(cursor), datingMatchList),
  unmatch: (matchId: string) => call('dating/matches/unmatch', datingAccepted, { matchId }),
  readMatch: (matchId: string) => call('dating/matches/read', datingAccepted, { matchId }),
  compatibility: () => call('dating/compatibility', compatibilityQuestionnaire),
  saveCompatibility: (input: CompatibilityInput) =>
    call(
      'dating/compatibility',
      compatibilityQuestionnaire,
      compatibilityInput.parse(input),
      'PUT',
    ),
  blindDate: () => call('dating/blind-date', blindDateView),
  queue: () => call('dating/blind-date/queue', blindDateView, {}),
  blindAction: (input: BlindDateInput) =>
    call('dating/blind-date', blindDateView, blindDateInput.parse(input)),
  chat: (id: string, before?: number) =>
    call(matchChat(id) + (before ? '?before=' + before : ''), datingChatView),
  chatConsent: (id: string, enabled: boolean) =>
    call(matchChat(id) + '/consent', datingAccepted, datingChatConsent.parse({ enabled }), 'PUT'),
  send: (id: string, input: DatingChatInput) =>
    call(matchChat(id), messageAck, datingChatInput.parse(input)),
  reportMessage: (id: string, input: DatingChatReport) =>
    call(matchChat(id) + '/report', datingAccepted, datingChatReport.parse(input)),
  rooms: (cursor?: string) => call('dating/rooms' + cursorQuery(cursor), socialRoomPage),
  room: (id: string) => call(roomPath(id), socialRoomDetail),
  createRoom: (input: DatingRoomCreateInput) =>
    call('dating/rooms', socialRoomKey, datingRoomCreate.parse(input)),
  joinRoom: (id: string) => call(roomPath(id) + '/join', mediaCredentials, {}),
  roomAction: (id: string, input: SocialRoomAction) =>
    call(roomPath(id) + '/actions', datingAccepted, datingRoomAction.parse(input)),
  reportRoom: (id: string, reason: 'spam' | 'harassment' | 'unsafe' | 'other') =>
    call(roomPath(id) + '/report', datingAccepted, socialRoomReport.parse({ reason })),
};
