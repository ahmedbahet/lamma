import { z } from 'zod';
import { operation } from './profiles';
import { paginated, pageParameters } from './pagination';
import { storyDone, storyEmoji, storyIdParam, storyReasons } from './stories';

const id = z.uuidv7();
const slug = z.string().regex(/^[a-z0-9-]{1,60}$/);
const person = z.strictObject({ id, username: z.string(), displayName: z.string() });
export const activityKind = z.enum(['GAME_COMPLETED', 'PUBLIC_ROOM_OPENED']);
export const activityItem = z.strictObject({
  id,
  kind: activityKind,
  actor: person,
  slug,
  roomId: id.nullable(),
  occurredAt: z.iso.datetime(),
  reacted: storyEmoji.nullable(),
});
export const activityPage = paginated(activityItem);
export const activityComments = z.array(
  z.strictObject({ id, actor: person, text: z.string(), createdAt: z.iso.datetime() }),
);
export const activityAction = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('hide') }),
  z.strictObject({ op: z.literal('mute') }),
  z.strictObject({ op: z.literal('react'), emoji: storyEmoji }),
  z.strictObject({ op: z.literal('report'), reason: storyReasons }),
  z.strictObject({
    op: z.literal('comment'),
    text: z.string().trim().min(1).max(500),
    clientId: z.uuid(),
  }),
  z.strictObject({ op: z.literal('join') }),
]);
export type ActivityAction = z.infer<typeof activityAction>;
export const activityActionResult = storyDone.extend({ roomId: id.optional() });
export const homeView = z.strictObject({
  displayName: z.string(),
  stories: z.array(z.strictObject({ id, owner: person, seen: z.boolean() })),
  featured: z.array(z.strictObject({ id, slug, titleAr: z.string(), titleEn: z.string() })),
  continuing: z.array(z.strictObject({ id, slug })),
  onlineFriends: z.array(person),
  liveRooms: z.array(z.strictObject({ id, title: z.string() })),
  dailyChallenges: z.array(z.strictObject({ id, slug, titleAr: z.string(), titleEn: z.string() })),
});
export const homePaths = {
  '/api/v1/home': { get: operation('homeOverview', homeView) },
  '/api/v1/home/activity': {
    get: { ...operation('friendActivity', activityPage), parameters: pageParameters },
  },
  '/api/v1/home/activity/{id}/comments': {
    get: { ...operation('activityComments', activityComments), parameters: storyIdParam },
  },
  '/api/v1/home/activity/{id}': {
    post: {
      ...operation('activityAction', activityActionResult, activityAction),
      parameters: storyIdParam,
    },
  },
};
