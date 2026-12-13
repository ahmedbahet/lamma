import { z } from 'zod';
import { assetId, variant } from './media';
import { paginated, pageParameters } from './pagination';
import { operation, empty } from './profiles';

export const storyId = z.uuidv7();
export const storyAudience = z.enum(['EVERYONE', 'FRIENDS', 'CLOSE_FRIENDS', 'CUSTOM']);
export const storyBackground = z.enum(['violet', 'blue', 'rose', 'charcoal']);
export const storySticker = z.discriminatedUnion('kind', [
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
export const storyPaths = {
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
