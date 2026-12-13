import {
  storyAction,
  storyActionResult,
  storyTargets,
  storyIds,
  storyInsightsView,
  type StoryAction,
  closeFriendIntent,
  closeFriends,
  pageQuery,
  startUpload,
  storyCard,
  storyDone,
  storyId,
  storyKey,
  storyPage,
  storyPublish,
  uploadTicket,
  type StoryPublish,
} from '@lamma/validation';
import { call } from './profiles';

export const stories = {
  stickerTargets: () => call('stories/sticker-targets', storyTargets),
  action: (id: string, input: StoryAction) =>
    call('stories/' + storyId.parse(id) + '/actions', storyActionResult, storyAction.parse(input)),
  insights: (id: string) => call('stories/' + storyId.parse(id) + '/insights', storyInsightsView),
  sequence: (id: string) => call('stories/' + storyId.parse(id) + '/sequence', storyIds),
  get: (id: string) => call('stories/' + storyId.parse(id), storyCard),
  publish: (input: StoryPublish) => call('stories', storyKey, storyPublish.parse(input)),
  archive: (cursor?: string) => {
    const query = pageQuery.parse({ cursor });
    return call(
      'stories/archive?' +
        new URLSearchParams({
          limit: String(query.limit),
          ...(query.cursor ? { cursor: query.cursor } : {}),
        }),
      storyPage,
    );
  },
  remove: (id: string) => call('stories/' + storyId.parse(id) + '/delete', storyDone, {}),
  closeFriends: () => call('stories/close-friends', closeFriends),
  setCloseFriend: (userId: string, enabled: boolean) =>
    call('stories/close-friends', storyDone, closeFriendIntent.parse({ userId, enabled })),
  reserve: (bytes: number, trim?: { startMs: number; durationMs: number }) =>
    call(
      'media/uploads',
      uploadTicket,
      startUpload.parse({
        bytes,
        story: true,
        idempotencyKey: crypto.randomUUID(),
        ...(trim ? { video: true, trim } : {}),
      }),
    ),
};
