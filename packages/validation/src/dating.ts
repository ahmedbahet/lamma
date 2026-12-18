import { z } from 'zod';
import { operation } from './profiles';
import { deliveryQuery } from './media';
import { pageParameters, paginated } from './pagination';
import { chatText, messageAck, messagePage, messageReport } from './messaging';
import {
  mediaCredentials,
  socialRoomAction,
  socialRoomDetail,
  socialRoomIdParam,
  socialRoomKey,
  socialRoomPage,
  socialRoomReport,
} from './social-rooms';

const datingUuid = z.uuidv7().overwrite((value) => value.toLowerCase());
export const datingUserId = datingUuid;
export const datingSafetyVersion = 1;
export const datingEnrollment = z.strictObject({
  optedIn: z.boolean(),
  safetyAcknowledged: z.boolean(),
  assurancePassed: z.boolean(),
  eligible: z.boolean(),
});
export const mockDatingAssurance = z.strictObject({ syntheticAccount: z.literal(true) });
export const datingConsent = z.discriminatedUnion('optedIn', [
  z.strictObject({ optedIn: z.literal(false) }),
  z.strictObject({ optedIn: z.literal(true), safetyVersion: z.literal(datingSafetyVersion) }),
]);
export type DatingConsent = z.infer<typeof datingConsent>;

export const datingGender = z.enum(['woman', 'man', 'another']);
export const datingRegion = z.enum([
  'cairo',
  'giza',
  'alexandria',
  'dakahlia',
  'red_sea',
  'beheira',
  'fayoum',
  'gharbia',
  'ismailia',
  'menofia',
  'minya',
  'qalyubia',
  'new_valley',
  'suez',
  'aswan',
  'assiut',
  'beni_suef',
  'port_said',
  'damietta',
  'sharqia',
  'south_sinai',
  'kafr_el_sheikh',
  'matrouh',
  'luxor',
  'qena',
  'north_sinai',
  'sohag',
]);
export const datingPrompt = z.enum(['ideal_day', 'favorite_game', 'small_joy']);
const distinct = <T>(items: T[]) => new Set(items).size === items.length;
const tags = z.array(z.string().trim().min(1).max(40)).max(12).refine(distinct);
export const datingProfileInput = z.strictObject({
  biography: z.string().trim().max(500),
  gender: datingGender,
  region: datingRegion,
  showRegion: z.boolean(),
  language: z.enum(['ar-EG', 'en']),
  interests: tags,
  games: tags,
  prompts: z
    .array(z.strictObject({ key: datingPrompt, answer: z.string().trim().min(1).max(160) }))
    .max(3)
    .refine((prompts) => distinct(prompts.map(({ key }) => key))),
  photoIds: z.array(datingUuid).max(6).refine(distinct),
});
export const datingPreferencesInput = z
  .strictObject({
    minAge: z.int().min(18).max(120),
    maxAge: z.int().min(18).max(120),
    genders: z.array(datingGender).min(1).max(3).refine(distinct),
    regions: z.array(datingRegion).max(27).refine(distinct),
    discoverable: z.boolean(),
  })
  .refine(({ minAge, maxAge }) => minAge <= maxAge);
export type DatingProfileInput = z.infer<typeof datingProfileInput>;
export type DatingPreferencesInput = z.infer<typeof datingPreferencesInput>;

export const datingPhotoQuery = deliveryQuery.extend({ variant: z.literal('dating-thumbnail') });
export const datingCard = z.strictObject({
  id: datingUserId,
  displayName: z.string(),
  age: z.int().min(18),
  region: datingRegion.nullable(),
  interests: z.array(z.string()),
  biography: z.string(),
  prompts: datingProfileInput.shape.prompts,
  photos: z.array(z.string().startsWith('/api/v1/dating/photos/')),
  sharedInterests: z.int().min(0),
  answerSimilarity: z.int().min(0).max(100).nullable(),
  confidence: z.int().min(0).max(100),
  illustrative: z.literal(true),
});
export const datingDiscovery = paginated(datingCard);
export const datingInteractionInput = z.strictObject({
  targetId: datingUserId,
  action: z.enum(['LIKE', 'PASS']),
  requestId: datingUuid,
});
export type DatingInteractionInput = z.infer<typeof datingInteractionInput>;
export const datingAccepted = z.strictObject({ accepted: z.literal(true) });
export const datingCrushSlot = z.int().min(1).max(5);
export const datingCrushSlots = z.strictObject({ occupied: z.array(datingCrushSlot).max(5) });
const slotIntent = { slot: datingCrushSlot, requestId: datingUuid };
export const datingCrushInput = z.discriminatedUnion('action', [
  z.strictObject({ ...slotIntent, action: z.literal('SET'), targetId: datingUserId }),
  z.strictObject({ ...slotIntent, action: z.literal('REMOVE') }),
]);
export type DatingCrushInput = z.infer<typeof datingCrushInput>;
export const compatibilityQuestionKey = z.enum([
  'planning',
  'new_things',
  'quiet_evenings',
  'outdoor_time',
]);
const compatibilityAnswers = z
  .array(z.strictObject({ question: compatibilityQuestionKey, value: z.int().min(1).max(5) }))
  .max(4)
  .refine((answers) => distinct(answers.map(({ question }) => question)));
export const compatibilityInput = z.strictObject({ answers: compatibilityAnswers });
export const compatibilityView = compatibilityInput.extend({
  questions: z.array(compatibilityQuestionKey),
});
export type CompatibilityInput = z.infer<typeof compatibilityInput>;

export const blindChoice = z.enum([
  'consentYes',
  'consentNo',
  'a',
  'b',
  'skip',
  'shareYes',
  'shareNo',
]);
export const blindReport = z.enum(['HARASSMENT', 'SAFETY', 'SPAM', 'OTHER']);
export const blindPhrase = z.enum(['hello', 'nice_to_meet', 'same_here', 'good_game', 'thanks']);
const blindIntent = { sessionId: datingUserId, requestId: datingUuid };
export const blindDateInput = z.discriminatedUnion('action', [
  z.strictObject({
    ...blindIntent,
    action: z.literal('CHOOSE'),
    turn: z.int().min(0).max(4),
    choice: blindChoice,
  }),
  z.strictObject({ ...blindIntent, action: z.literal('EXIT') }),
  z.strictObject({ ...blindIntent, action: z.literal('REPORT'), reason: blindReport }),
  z.strictObject({ ...blindIntent, action: z.literal('SAY'), phrase: blindPhrase }),
]);
export type BlindDateInput = z.infer<typeof blindDateInput>;
export const blindDateSummary = z.strictObject({
  matched: z.int().nonnegative(),
  different: z.int().nonnegative(),
  declined: z.int().nonnegative(),
});
export const compatibilityQuestionnaire = compatibilityView.extend({
  latestResult: blindDateSummary.nullable(),
});
export const blindDateView = z.discriminatedUnion('stage', [
  z.strictObject({ stage: z.literal('NONE') }),
  z.strictObject({ stage: z.literal('QUEUED'), sessionId: datingUserId }),
  z.strictObject({ stage: z.literal('CLOSED'), sessionId: datingUserId }),
  z.strictObject({
    stage: z.literal('PLAYING'),
    sessionId: datingUserId,
    turn: z.int().min(0).max(4),
    expiresAt: z.iso.datetime(),
    controls: z.array(blindChoice),
    prompt: z.strictObject({ ar: z.string(), en: z.string() }).nullable(),
    options: z.array(z.strictObject({ id: z.enum(['a', 'b']), ar: z.string(), en: z.string() })),
    summary: blindDateSummary.nullable(),
    messages: z
      .array(z.strictObject({ id: z.uuidv7(), mine: z.boolean(), phrase: blindPhrase }))
      .max(12),
  }),
  z.strictObject({
    stage: z.literal('REVEALED'),
    sessionId: datingUserId,
    profile: datingCard,
    summary: blindDateSummary,
  }),
]);
export const blindDateGameState = z.record(z.string(), z.json());
export const blindDateGameView = z.object({
  ar: z.string(),
  en: z.string(),
  social: z.object({
    controls: z.array(blindChoice),
    options: z
      .array(z.object({ id: z.enum(['a', 'b']), ar: z.string(), en: z.string() }))
      .optional(),
    summary: blindDateSummary.optional(),
  }),
});
export const datingMatchAction = z.strictObject({ matchId: datingUserId });
export const datingChatConsent = z.strictObject({ enabled: z.boolean() });
export const datingChatInput = z.strictObject({ clientId: datingUuid, text: chatText });
export type DatingChatInput = z.infer<typeof datingChatInput>;
export const datingChatView = z.strictObject({
  consented: z.boolean(),
  messages: messagePage.nullable(),
});
export const datingChatReport = messageReport.extend({ messageId: datingUuid });
export type DatingChatReport = z.infer<typeof datingChatReport>;
const matchParameter = {
  name: 'matchId',
  in: 'path',
  required: true,
  schema: z.toJSONSchema(datingUserId),
};
export const datingRoomCreate = z.strictObject({
  clientId: datingUuid,
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500),
  language: z.enum(['ar-EG', 'en']),
});
export type DatingRoomCreateInput = z.infer<typeof datingRoomCreate>;
export const datingRoomAction = socialRoomAction.refine(({ op }) => op !== 'game' && op !== 'chat');
export const datingMatchList = paginated(
  z.strictObject({
    id: datingUserId,
    partner: z.strictObject({ id: datingUserId, displayName: z.string() }),
    matchedAt: z.iso.datetime(),
    unread: z.boolean(),
  }),
);

export const datingPaths = {
  '/api/v1/dating/rooms': {
    get: { ...operation('listSpeedDatingRooms', socialRoomPage), parameters: pageParameters },
    post: operation('createSpeedDatingRoom', socialRoomKey, datingRoomCreate),
  },
  '/api/v1/dating/rooms/{id}': {
    get: { ...operation('readSpeedDatingRoom', socialRoomDetail), parameters: socialRoomIdParam },
  },
  '/api/v1/dating/rooms/{id}/join': {
    post: { ...operation('joinSpeedDatingRoom', mediaCredentials), parameters: socialRoomIdParam },
  },
  '/api/v1/dating/rooms/{id}/actions': {
    post: {
      ...operation('manageSpeedDatingRoom', datingAccepted, datingRoomAction),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/dating/rooms/{id}/report': {
    post: {
      ...operation('reportSpeedDatingRoom', datingAccepted, socialRoomReport),
      parameters: socialRoomIdParam,
    },
  },
  '/api/v1/dating/matches/{matchId}/chat': {
    get: {
      ...operation('readDatingChat', datingChatView),
      parameters: [
        matchParameter,
        ...['after', 'before', 'limit'].map((name) => ({
          name,
          in: 'query',
          schema: { type: 'integer' },
        })),
      ],
    },
    post: {
      ...operation('sendDatingMessage', messageAck, datingChatInput),
      parameters: [matchParameter],
    },
  },
  '/api/v1/dating/matches/{matchId}/chat/consent': {
    put: {
      ...operation('updateDatingChatConsent', datingAccepted, datingChatConsent),
      parameters: [matchParameter],
    },
  },
  '/api/v1/dating/matches/{matchId}/chat/report': {
    post: {
      ...operation('reportDatingMessage', datingAccepted, datingChatReport),
      parameters: [matchParameter],
    },
  },
  '/api/v1/dating/compatibility': {
    get: operation('readDatingCompatibility', compatibilityQuestionnaire),
    put: operation(
      'replaceDatingCompatibilityAnswers',
      compatibilityQuestionnaire,
      compatibilityInput,
    ),
  },
  '/api/v1/dating/blind-date': {
    get: operation('readBlindDate', blindDateView),
    post: operation('applyBlindDateAction', blindDateView, blindDateInput),
  },
  '/api/v1/dating/blind-date/queue': { post: operation('enterBlindDateQueue', blindDateView) },
  '/api/v1/dating/crushes': {
    get: operation('readDatingCrushSlots', datingCrushSlots),
    put: operation('updateDatingCrushSlot', datingAccepted, datingCrushInput),
  },
  '/api/v1/dating/enrollment': {
    get: operation('datingEnrollment', datingEnrollment),
    put: operation('setDatingConsent', datingEnrollment, datingConsent),
  },
  '/api/v1/dating/assurance/mock': {
    post: operation('verifySyntheticDatingAccount', datingEnrollment, mockDatingAssurance),
  },
  '/api/v1/dating/profile': {
    get: operation('readDatingProfile', datingProfileInput.nullable()),
    put: operation('saveDatingProfile', datingProfileInput, datingProfileInput),
  },
  '/api/v1/dating/preferences': {
    get: operation('readDatingPreferences', datingPreferencesInput.nullable()),
    put: operation('saveDatingPreferences', datingPreferencesInput, datingPreferencesInput),
  },
  '/api/v1/dating/discover': {
    get: { ...operation('discoverDatingProfiles', datingDiscovery), parameters: pageParameters },
  },
  '/api/v1/dating/interactions': {
    post: operation('submitDatingInteraction', datingAccepted, datingInteractionInput),
  },
  '/api/v1/dating/matches': {
    get: { ...operation('readDatingMatches', datingMatchList), parameters: pageParameters },
  },
  '/api/v1/dating/likes': {
    get: { ...operation('readMutualDatingLikes', datingMatchList), parameters: pageParameters },
  },
  '/api/v1/dating/matches/unmatch': {
    post: operation('unmatchDatingPartner', datingAccepted, datingMatchAction),
  },
  '/api/v1/dating/matches/read': {
    post: operation('readDatingMatchNotice', datingAccepted, datingMatchAction),
  },
  '/api/v1/dating/photos/{candidateId}/{assetId}': {
    get: {
      operationId: 'datingPhoto',
      parameters: [
        ...['candidateId', 'assetId'].map((name) => ({
          name,
          in: 'path',
          required: true,
          schema: z.toJSONSchema(datingUserId),
        })),
        ...Object.entries(datingPhotoQuery.shape).map(([name, schema]) => ({
          name,
          in: 'query',
          required: true,
          schema: z.toJSONSchema(schema),
        })),
      ],
      responses: {
        200: { description: 'Authorized dating thumbnail', content: { 'image/webp': {} } },
      },
    },
  },
};
