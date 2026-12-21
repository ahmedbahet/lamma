import { z } from 'zod';
import { reportReason } from './reporting';
import { assetId, variant } from './media';
import { paginated, pageParameters } from './pagination';
import { operation, empty } from './profiles';

export const storyId = z.uuidv7();
export const storyAudience = z.enum(['EVERYONE', 'FRIENDS', 'CLOSE_FRIENDS', 'CUSTOM']);
export const storyBackground = z.enum(['violet', 'blue', 'rose', 'charcoal']);
export const storyDrawing = z
  .array(
    z
      .array(z.tuple([z.int().min(0).max(1000), z.int().min(0).max(1000)]))
      .min(1)
      .max(120),
  )
  .min(1)
  .max(24);
export type StoryDrawing = z.infer<typeof storyDrawing>;
const gameSlug = z.string().regex(/^[a-z0-9-]{1,60}$/);
export const storyTargets = z.strictObject({
  games: z.array(gameSlug),
  rooms: z.array(z.strictObject({ id: storyId, slug: gameSlug, createdAt: z.iso.datetime() })),
});
export const storySticker = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('drawing'), lines: storyDrawing }),
  z.strictObject({ kind: z.literal('emoji'), emoji: z.enum(['❤️', '😂', '🔥', '👏']) }),
  z.strictObject({ kind: z.literal('question'), text: z.string().trim().min(1).max(160) }),
  z.strictObject({ kind: z.literal('game'), slug: z.string().regex(/^[a-z0-9-]{1,60}$/) }),
  z.strictObject({ kind: z.literal('room'), roomId: z.uuidv7() }),
  z.strictObject({ kind: z.literal('achievement'), text: z.string().trim().min(1).max(120) }),
]);
export const storyPoll = z.strictObject({
  question: z.string().trim().min(1).max(160),
  options: z.array(z.string().trim().min(1).max(70)).min(2).max(4),
});
export const storyCard = z.strictObject({
  id: storyId,
  isOwner: z.boolean(),
  voted: z.int().min(0).max(3).nullable(),
  owner: z.strictObject({ id: z.uuidv7(), displayName: z.string(), username: z.string() }),
  publishedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  deleteAt: z.iso.datetime(),
  text: z.string(),
  background: storyBackground,
  sticker: storySticker.nullable(),
  media: z.strictObject({ id: assetId, variant }).nullable(),
  poll: storyPoll.nullable(),
});
export type StoryCard = z.infer<typeof storyCard>;
export const storyIdParam = [
  { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(storyId) },
];
export const storyPage = paginated(storyCard);
export const storyDone = z.strictObject({ ok: z.literal(true) });
const storyPeople = z
  .array(z.uuidv7())
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length);
export const storyPublish = z
  .strictObject({
    clientId: z.uuid(),
    audience: storyAudience,
    text: z.string().trim().max(500).default(''),
    background: storyBackground.default('violet'),
    assetId: assetId.optional(),
    recipients: storyPeople.default([]),
    exclusions: storyPeople.default([]),
    poll: storyPoll.optional(),
    sticker: storySticker.optional(),
  })
  .refine(
    (input) =>
      (!!input.text || !!input.assetId || !!input.poll || !!input.sticker) &&
      (input.audience === 'CUSTOM' ? input.recipients.length > 0 : input.recipients.length === 0),
  );
export type StoryPublish = z.input<typeof storyPublish>;
export type ValidStoryPublish = z.output<typeof storyPublish>;
export const storyKey = z.strictObject({ id: storyId });
export const closeFriends = z.array(z.uuidv7());
export const closeFriendIntent = z.strictObject({ userId: z.uuidv7(), enabled: z.boolean() });
export const storyEmoji = z.enum(['❤️', '😂', '🔥', '👏']);
export const storyReasons = reportReason;
export const storyAction = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('view') }),
  z.strictObject({ op: z.literal('react'), emoji: storyEmoji }),
  z.strictObject({ op: z.literal('vote'), choice: z.int().min(0).max(3) }),
  z.strictObject({ op: z.literal('report'), reason: storyReasons }),
  z.strictObject({ op: z.literal('mute') }),
  z.strictObject({ op: z.literal('join') }),
  z.strictObject({
    op: z.literal('reply'),
    clientId: z.uuidv7(),
    text: z.string().trim().min(1).max(500),
  }),
]);
export type StoryAction = z.infer<typeof storyAction>;
export const storyActionResult = storyDone.extend({
  chatId: z.uuidv7().optional(),
  roomId: z.uuidv7().optional(),
});
export const storyIds = z.array(storyId);
const summaryCount = z.int().nonnegative();
export const storyInsightsView = z.strictObject({
  views: summaryCount,
  reactions: z.array(z.strictObject({ emoji: storyEmoji, count: summaryCount })),
  votes: z.array(z.strictObject({ option: z.string(), count: summaryCount })),
  viewers: z.array(z.strictObject({ displayName: z.string(), viewedAt: z.iso.datetime() })),
});
export const storyPaths = {
  '/api/v1/stories/sticker-targets': { get: operation('storyStickerTargets', storyTargets) },
  '/api/v1/stories/{id}/actions': {
    post: {
      ...operation('interactWithStory', storyActionResult, storyAction),
      parameters: storyIdParam,
    },
  },
  '/api/v1/stories/{id}/insights': {
    get: { ...operation('storyInsights', storyInsightsView), parameters: storyIdParam },
  },
  '/api/v1/stories/{id}/sequence': {
    get: { ...operation('storySequence', storyIds), parameters: storyIdParam },
  },
  '/api/v1/stories': { post: operation('publishStory', storyKey, storyPublish) },
  '/api/v1/stories/close-friends': {
    get: operation('closeFriends', closeFriends),
    post: operation('setCloseFriend', storyDone, closeFriendIntent),
  },
  '/api/v1/stories/archive': {
    get: { ...operation('storyArchive', storyPage), parameters: pageParameters },
  },
  '/api/v1/stories/{id}/delete': {
    post: { ...operation('deleteStory', storyDone, empty), parameters: storyIdParam },
  },
  '/api/v1/stories/{id}': {
    get: { ...operation('getStory', storyCard), parameters: storyIdParam },
  },
};
