import { z } from 'zod';
import { reportReason } from './reporting';
import { operation } from './profiles';
import { imported, questionImport } from './questions';

export const visibleSubmissionReport = z.strictObject({
  kind: z.literal('report_submission'),
  reason: reportReason,
  submission: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('clue'), seat: z.int().min(1).max(12) }),
    z.strictObject({ kind: z.literal('remark'), seat: z.int().min(1).max(12) }),
    z.strictObject({ kind: z.literal('bluff'), optionId: z.string().min(1).max(128) }),
  ]),
});
export type VisibleSubmission = z.infer<typeof visibleSubmissionReport>['submission'];
export const gameId = z.uuidv7();
const kind = z.enum(['PRIVATE_CASUAL', 'PUBLIC_CASUAL']);
const code = z.string().regex(/^[\w-]{32}$/);
export const roomSettings = z.strictObject({
  impostorRule: z.enum(['elimination', 'lastGuess']).optional(),
  accuracyOnly: z.boolean().optional(),
  contentLocale: z.enum(['ar-EG', 'en']).optional(),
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
  kind: z.enum(['PRIVATE_CASUAL', 'PUBLIC_CASUAL', 'BATTLE']),
  roomId: gameId,
  phase: z.enum(['LOBBY', 'STARTED', 'CLOSED']),
  memberId: gameId,
  matchId: gameId.nullable(),
  battle: z.strictObject({
    mode: z.enum(['RANKED', 'DUEL', 'PAIRS', 'SQUAD', 'FRIENDLY', 'DAILY', 'TOURNAMENT']),
    standings: z.array(z.strictObject({
      memberId: gameId,
      side: z.int().min(0).max(1).nullable(),
      rating: z.int().nonnegative().nullable(),
      provisional: z.boolean(),
      streak: z.int().nonnegative(),
    })),
  }).optional(),
  code: code.optional(),
  members: z.array(
    z.strictObject({
      id: gameId,
      host: z.boolean(),
      ready: z.boolean(),
      nickname: z.string().max(24).optional(),
    }),
  ),
});
export const roomReply = z.union([roomView, z.strictObject({ left: z.literal(true) })]);
const parameters = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(gameId) }];
import { eventEnvelope, gameEvents, gameNotice } from '@lamma/event-contracts';
const version = z.int().min(0).max(2147483647);
const base = eventEnvelope.extend({ schemaVersion: z.literal(1), sequence: z.never().optional() });
export const gameReportStatusRequest = base.extend({
  eventType: z.literal(gameEvents.reportStatusRequest),
  payload: z.strictObject({ reportId: gameId, round: z.int().min(1).max(100) }),
});
export const gameReportStatus = base.extend({
  eventType: z.literal(gameEvents.reportStatus),
  payload: z.strictObject({ reportId: gameId, status: z.enum(['pending', 'recorded', 'not_recorded']) }),
});
export const gameSubmit = base.extend({
  eventType: z.literal(gameEvents.submit),
  payload: z.strictObject({
    stateVersion: version,
    action: z.union([
      z.record(z.string(), z.json()),
      z.string(),
      z.number(),
      z.boolean(),
      z.array(z.json()),
    ]),
  }),
});
export const gameCommand = z.strictObject({ sessionId: gameId, event: gameSubmit });
export const gameReady = base.extend({
  eventType: z.literal(gameEvents.ready),
  payload: z.strictObject({ ready: z.boolean() }),
});
export const gameReconnect = base.extend({
  eventType: z.literal(gameEvents.reconnect),
  payload: z.strictObject({ stateVersion: version, recovering: z.literal(true).optional() }),
});
export const gameDelivery = gameNotice.extend({
  payload: z.union([
    z.strictObject({
      scope: z.literal('room'),
      memberId: gameId.optional(),
      room: roomView.omit({ code: true }),
    }),
    z.strictObject({
      scope: z.literal('match'),
      actionId: gameId.optional(),
      stateVersion: version,
      round: z.int().positive(),
      deadline: z.int().nullable(),
      phase: z.string(),
      view: z.json(),
    }),
  ]),
});
const pollOption = z.strictObject({
  id: z.string(),
  ar: z.string(),
  en: z.string(),
  seat: z.int().positive().optional(),
  votes: z.int().nonnegative(),
});
export const similaritySummary = z.strictObject({
  matched: z.int().nonnegative(),
  different: z.int().nonnegative(),
  declined: z.int().nonnegative(),
});
export const matchResults = z.strictObject({
  scores: z.record(gameId, z.number().finite()),
  unscored: z.literal(true).optional(),
  compatibility: z
    .strictObject({
      summary: similaritySummary.nullable(),
      shareAllowed: z.boolean(),
    })
    .optional(),
  polls: z
    .array(
      z.strictObject({
        ar: z.string(),
        en: z.string(),
        options: z.array(pollOption),
      }),
    )
    .optional(),
});
export const historyQuery = z.strictObject({ cursor: gameId.optional() });
export const historyPage = z.strictObject({
  items: z.array(
    z.strictObject({ id: gameId, slug: z.string(), score: z.number(), date: z.iso.datetime() }),
  ),
  nextCursor: gameId.nullable(),
});
export const partyView = z.strictObject({
  ar: z.string(),
  en: z.string(),
  options: z
    .array(z.strictObject({ id: z.string(), label: z.string() }))
    .length(4)
    .optional(),
  scores: matchResults.shape.scores,
  answered: z.boolean(),
  subject: gameId.optional(),
  correct: z.string().nullable().optional(),
  category: z.string().optional(),
  difficulty: z.number().optional(),
  hint: z.strictObject({ ar: z.string(), en: z.string() }).optional(),
  social: z
    .strictObject({
      controls: z.array(
        z.enum([
          'truth',
          'dare',
          'done',
          'skip',
          'joinNominations',
          'optOut',
          'leavePoll',
          'consentYes',
          'consentNo',
          'shareYes',
          'shareNo',
        ]),
      ),
      options: z.array(pollOption.partial({ votes: true })).optional(),
      message: z
        .enum([
          'nominationPrompt',
          'leftPoll',
          'compatibilityConsent',
          'compatibilityShare',
          'compatibilityFinished',
        ])
        .optional(),
      summary: similaritySummary.optional(),
    })
    .optional(),
  bluff: z
    .strictObject({
      stage: z.enum(['bluff', 'vote', 'reveal']),
      options: z.array(
        z.strictObject({ id: z.string(), label: z.string(), disabled: z.boolean() }),
      ),
    })
    .optional(),
});
const bilingual = z.strictObject({ ar: z.string(), en: z.string() });
const seatText = z.strictObject({ seat: z.int().positive(), text: z.string().max(80) });
export const impostorView = z.strictObject({
  scores: matchResults.shape.scores,
  impostor: z.strictObject({
    stage: z.enum(['clue', 'discussion', 'vote', 'guess', 'reveal']),
    ownSeat: z.int().positive().optional(),
    role: z.enum(['impostor', 'crew']),
    word: bilingual.optional(),
    category: bilingual,
    clues: z.array(seatText).max(12),
    remarks: z.array(seatText).max(12),
    candidates: z.array(z.int().positive()).max(12),
    answered: z.boolean(),
  }),
});
export type ImpostorView = z.infer<typeof impostorView>;

const coordinate = z.int().min(0).max(1000);
export const drawingView = z.strictObject({
  scores: matchResults.shape.scores,
  drawing: z.strictObject({
    drawer: z.boolean(),
    word: bilingual.optional(),
    batches: z
      .array(z.array(z.tuple([coordinate, coordinate, coordinate, coordinate])).max(24))
      .max(60),
    solved: z.boolean(),
    reported: z.boolean(),
    finished: z.boolean(),
  }),
});
export type DrawingView = z.infer<typeof drawingView>;

export const skillView = z.union([
  z.strictObject({
    board: z.array(z.string().nullable()),
    turn: z.boolean(),
    winner: z.string().nullable(),
    finished: z.boolean(),
  }),
  z.strictObject({
    tiles: z.array(
      z.strictObject({ id: z.int(), value: z.int().nullable(), matched: z.boolean() }),
    ),
    scores: matchResults.shape.scores,
    turn: z.boolean(),
    pending: z.boolean(),
    finished: z.boolean(),
  }),
  z.strictObject({
    letters: z.string(),
    words: z.array(z.string()),
    scores: matchResults.shape.scores,
    finished: z.boolean(),
  }),
  z.strictObject({ cue: z.int().nullable(), responded: z.boolean(), finished: z.boolean() }),
]);
export const challengeView = z.strictObject({
  scores: matchResults.shape.scores,
  challenge: z.discriminatedUnion('slug', [
    z.strictObject({ slug: z.literal('word-challenge'), view: skillView }),
    z.strictObject({
      slug: z.enum(['egyptian-trivia', 'guess-emoji', 'riddles', 'would-you-rather']),
      view: partyView,
    }),
  ]),
});
export type ChallengeView = z.infer<typeof challengeView>;
export type SkillView = z.infer<typeof skillView>;
export type PartyView = z.infer<typeof partyView>;
export type RoomView = z.infer<typeof roomView>;
export const joinCode = code;
export const nickname = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .regex(/^[\p{Script=Arabic}a-zA-Z0-9 ]+$/u)
  .regex(/[\p{L}]/u);
export const guestIntent = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('join'), code, nickname }),
  z.strictObject({ op: z.literal('warmup'), roomId: gameId, option: z.enum(['a', 'b', 'c', 'd']) }),
]);
export type GuestIntent = z.infer<typeof guestIntent>;
export const guestReply = z.strictObject({ roomId: gameId, correct: z.number().optional() });
export const replayRequest = z.strictObject({
  requestId: gameId,
  kind: z.enum(['rematch', 'challenge']),
});
export type ReplayRequest = z.infer<typeof replayRequest>;
export const roomActivity = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('open'), code }),
  z.strictObject({ op: z.literal('share'), roomId: gameId }),
]);
export type RoomActivity = z.infer<typeof roomActivity>;
export const recorded = z.strictObject({ recorded: z.boolean() });
export const quickPlayGames = ['xo', 'four-in-a-row', 'memory-match', 'quick-reflex'] as const;
export const quickPlayRegion = z.enum(['eg', 'mena']);
export const matchmakingCreate = z.strictObject({
  requestId: gameId,
  slug: z.enum(quickPlayGames),
  region: quickPlayRegion,
  ranked: z.literal(true).optional(),
});
export type MatchmakingCreate = z.infer<typeof matchmakingCreate>;
export const matchmakingCancel = z.strictObject({ op: z.literal('cancel') });
export const matchmakingTicket = z.strictObject({
  id: gameId,
  slug: matchmakingCreate.shape.slug,
  region: quickPlayRegion,
  ranked: z.literal(true).optional(),
  status: z.enum(['WAITING', 'MATCHED', 'CANCELLED', 'EXPIRED']),
  expiresAt: z.iso.datetime(),
  roomId: gameId.nullable(),
});
export type MatchmakingTicket = z.infer<typeof matchmakingTicket>;
export const popularGamesReply = z.strictObject({
  slugs: z.array(z.string().min(1).max(80)).max(6),
});
export const gamePaths = {
  '/api/v1/games/popular': { get: operation('popularGames', popularGamesReply) },
  '/api/v1/matchmaking/tickets': {
    post: operation('matchmakingCreate', matchmakingTicket, matchmakingCreate),
  },
  '/api/v1/matchmaking/tickets/{id}': {
    get: { ...operation('matchmakingRead', matchmakingTicket), parameters },
    post: { ...operation('matchmakingCancel', matchmakingTicket, matchmakingCancel), parameters },
  },
  '/api/v1/rooms/activity': { post: operation('roomActivity', recorded, roomActivity) },
  '/api/v1/matches/{id}/replay': {
    post: { ...operation('replayMatch', roomView, replayRequest), parameters },
  },
  '/api/v1/rooms/guest': { post: operation('guestEntry', guestReply, guestIntent) },
  '/api/v1/matches/history': {
    get: {
      ...operation('matchHistory', historyPage),
      parameters: [{ name: 'cursor', in: 'query', schema: z.toJSONSchema(gameId) }],
    },
  },
  '/api/v1/admin/questions/import': {
    post: operation('importQuestions', imported, questionImport),
  },
  '/api/v1/matches/{id}/results': {
    get: { ...operation('matchResults', matchResults), parameters },
  },
  '/api/v1/rooms': { post: operation('createRoom', roomView, newRoom) },
  '/api/v1/rooms/{id}': {
    get: { ...operation('room', roomView), parameters },
    post: { ...operation('roomAction', roomReply, roomIntent), parameters },
  },
};
