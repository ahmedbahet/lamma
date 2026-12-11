import { call } from './profiles';
import {
  newRoom,
  roomView,
  roomIntent,
  gameId,
  matchResults,
  historyPage,
  type RoomIntent,
  type CreateRoom,
} from '@lamma/validation';
export const games = {
  create: (input: CreateRoom) => call('rooms', roomView, newRoom.parse(input)),
  room: (id: string, intent?: RoomIntent) =>
    call('rooms/' + gameId.parse(id), roomView, intent ? roomIntent.parse(intent) : undefined),
  results: (id: string) => call('matches/' + gameId.parse(id) + '/results', matchResults),
  history: (cursor?: string) =>
    call('matches/history' + (cursor ? '?cursor=' + gameId.parse(cursor) : ''), historyPage),
};
