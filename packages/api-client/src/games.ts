import { call } from './profiles';
import {
  newRoom,
  popularGamesReply,
  roomView,
  roomIntent,
  gameId,
  matchResults,
  matchmakingCreate,
  matchmakingTicket,
  matchmakingCancel,
  type MatchmakingCreate,
  recorded,
  roomActivity,
  replayRequest,
  type ReplayRequest,
  historyPage,
  type RoomIntent,
  type CreateRoom,
} from '@lamma/validation';
export const games = {
  popular: () => call('games/popular', popularGamesReply),
  quickPlay: (input: MatchmakingCreate) =>
    call('matchmaking/tickets', matchmakingTicket, matchmakingCreate.parse(input)),
  ticket: (id: string) => call('matchmaking/tickets/' + gameId.parse(id), matchmakingTicket),
  cancelTicket: (id: string) =>
    call(
      'matchmaking/tickets/' + gameId.parse(id),
      matchmakingTicket,
      matchmakingCancel.parse({ op: 'cancel' }),
    ),
  shared: (roomId: string) =>
    call('rooms/activity', recorded, roomActivity.parse({ op: 'share', roomId })),
  replay: (id: string, input: ReplayRequest) =>
    call('matches/' + gameId.parse(id) + '/replay', roomView, replayRequest.parse(input)),
  create: (input: CreateRoom) => call('rooms', roomView, newRoom.parse(input)),
  room: (id: string, intent?: RoomIntent) =>
    call('rooms/' + gameId.parse(id), roomView, intent ? roomIntent.parse(intent) : undefined),
  results: (id: string) => call('matches/' + gameId.parse(id) + '/results', matchResults),
  history: (cursor?: string) =>
    call('matches/history' + (cursor ? '?cursor=' + gameId.parse(cursor) : ''), historyPage),
};
