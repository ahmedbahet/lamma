import {
  activityAction,
  activityActionResult,
  activityComments,
  activityPage,
  homeView,
  pageQuery,
  storyId,
  type ActivityAction,
} from '@lamma/validation';
import { call } from './profiles';

export const home = {
  overview: () => call('home', homeView),
  activity: (cursor?: string) => {
    const query = pageQuery.parse({ cursor });
    return call(
      'home/activity?' +
        new URLSearchParams({
          limit: String(query.limit),
          ...(query.cursor ? { cursor: query.cursor } : {}),
        }),
      activityPage,
    );
  },
  comments: (id: string) =>
    call('home/activity/' + storyId.parse(id) + '/comments', activityComments),
  action: (id: string, input: ActivityAction) =>
    call('home/activity/' + storyId.parse(id), activityActionResult, activityAction.parse(input)),
};
