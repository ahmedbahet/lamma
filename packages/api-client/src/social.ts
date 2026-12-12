import { call } from './profiles';
import {
  gameId,
  friendList,
  friendRemoved,
  userBlocked,
  userUnblocked,
  blockList,
  friendRequestView,
  requestList,
  friendRequestCreate,
  friendRequestAction,
  discoveryPreferences,
  discoveryQuery,
  discoveryResults,
  communityCreate,
  communityIntent,
  communityInteraction,
  communityPostCreate,
  communityView,
  communityList,
  communityPosts,
  communityPostDetails,
  communityResult,
  communityInviteList,
  communityRequestList,
  communityMemberList,
  communityBanList,
  communityReportList,
  searchQuery,
  searchResults,
  type FriendRequestCreate,
  type CommunityCreate,
  type CommunityIntent,
  type CommunityInteraction,
  type CommunityPostCreate,
  type DiscoveryPreferences,
  type DiscoveryQuery,
  type SearchQuery,
  pageQuery,
} from '@lamma/validation';
const query = (data: object) =>
  new URLSearchParams(
    Object.entries(data)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString();
export const social = {
  discover: (input: DiscoveryQuery) =>
    call('discover/users?' + query(discoveryQuery.parse(input)), discoveryResults),
  preferences: () => call('discover/preferences', discoveryPreferences),
  setPreferences: (input: DiscoveryPreferences) =>
    call('discover/preferences', discoveryPreferences, discoveryPreferences.parse(input)),
  friends: (cursor?: string) =>
    call('friendships?' + query(pageQuery.parse({ cursor })), friendList),
  requests: (cursor?: string) =>
    call('friendships/requests?' + query(pageQuery.parse({ cursor })), requestList),
  request: (input: FriendRequestCreate) =>
    call('friendships/requests', friendRequestView, friendRequestCreate.parse(input)),
  respond: (id: string, action: 'accept' | 'decline' | 'cancel') =>
    call(
      'friendships/requests/' + gameId.parse(id),
      friendRequestView,
      friendRequestAction.parse({ action }),
    ),
  remove: (id: string) => call('friendships/' + gameId.parse(id) + '/remove', friendRemoved, {}),
  block: (id: string) => call('friendships/blocks/' + gameId.parse(id), userBlocked, {}),
  blocks: (cursor?: string) =>
    call('friendships/blocks?' + query(pageQuery.parse({ cursor })), blockList),
  unblock: (id: string) =>
    call('friendships/blocks/' + gameId.parse(id) + '/remove', userUnblocked, {}),
  communities: (cursor?: string) =>
    call('communities?' + query(pageQuery.parse({ cursor })), communityList),
  createCommunity: (input: CommunityCreate) =>
    call('communities', communityView, communityCreate.parse(input)),
  community: (id: string) => call('communities/' + gameId.parse(id), communityView),
  communityAction: (id: string, input: CommunityIntent) =>
    call('communities/' + gameId.parse(id), communityResult, communityIntent.parse(input)),
  communityRequests: (id: string, cursor?: string) =>
    call(
      'communities/' + gameId.parse(id) + '/requests?' + query(pageQuery.parse({ cursor })),
      communityRequestList,
    ),
  members: (id: string, cursor?: string) =>
    call(
      'communities/' + gameId.parse(id) + '/members?' + query(pageQuery.parse({ cursor })),
      communityMemberList,
    ),
  bans: (id: string, cursor?: string) =>
    call(
      'communities/' + gameId.parse(id) + '/bans?' + query(pageQuery.parse({ cursor })),
      communityBanList,
    ),
  reports: (id: string, cursor?: string) =>
    call(
      'communities/' + gameId.parse(id) + '/reports?' + query(pageQuery.parse({ cursor })),
      communityReportList,
    ),
  invites: (cursor?: string) =>
    call('communities/invites?' + query(pageQuery.parse({ cursor })), communityInviteList),
  posts: (id: string, cursor?: string) =>
    call(
      'communities/' + gameId.parse(id) + '/posts?' + query(pageQuery.parse({ cursor })),
      communityPosts,
    ),
  post: (id: string, input: CommunityPostCreate) =>
    call(
      'communities/' + gameId.parse(id) + '/posts',
      communityResult,
      communityPostCreate.parse(input),
    ),
  postDetails: (id: string, cursor?: string) =>
    call(
      'communities/posts/' + gameId.parse(id) + '?' + query(pageQuery.parse({ cursor })),
      communityPostDetails,
    ),
  interact: (id: string, input: CommunityInteraction) =>
    call(
      'communities/posts/' + gameId.parse(id),
      communityResult,
      communityInteraction.parse(input),
    ),
  search: (input: SearchQuery) => call('search?' + query(searchQuery.parse(input)), searchResults),
};
