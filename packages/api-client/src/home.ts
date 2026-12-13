import {
  activityAction,
  activityActionResult,
  activityComments,
  activityPage,
  homeView,
  activityQuery,
  feedSettings,
  feedPreference,
  type FeedMode,
  storyId,
  type ActivityAction,
} from '@lamma/validation';
import { call } from './profiles';

export const home = {
  overview: () => call('home', homeView),
  feedSettings: () => call('home/feed-settings', feedSettings),
  setFeedMode: (mode: FeedMode) =>
    call('home/feed-settings', feedSettings, feedPreference.parse({ mode })),
  activity: (page?: { cursor: string; snapshotAt: string }) => {
    const query = activityQuery.parse(page ?? {});
    return call(
      'home/activity?' +
        new URLSearchParams({
          limit: String(query.limit),
          ...(query.cursor ? { cursor: query.cursor } : {}),
          ...(query.snapshotAt ? { snapshotAt: query.snapshotAt } : {}),
        }),
      activityPage,
    );
  },
  comments: (id: string) =>
    call('home/activity/' + storyId.parse(id) + '/comments', activityComments),
  action: (id: string, input: ActivityAction) =>
    call('home/activity/' + storyId.parse(id), activityActionResult, activityAction.parse(input)),
};
