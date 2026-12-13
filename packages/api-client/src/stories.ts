import {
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
