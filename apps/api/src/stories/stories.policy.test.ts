import { expect, it } from 'vitest';
import { storyDeadline, type StoryAccess } from './stories.policy';
import { storyRetention } from './story-retention';

it('checks the exact expiry boundary and excludes access before audience rules', () => {
  const owner = { id: 'author', state: 'ACTIVE', restrictedFeatures: [] };
  const viewer = { ...owner, id: 'viewer' };
  const story: StoryAccess = {
    ...storyRetention(new Date('2027-08-31T23:59:58.123Z')),
    ownerId: owner.id,
    audience: 'EVERYONE',
    deletedAt: null,
  };
  const access = {
    blocked: false,
    profileVisible: true,
    friends: true,
    closeFriends: false,
    included: false,
    excluded: false,
  };
  const expires = story.expiresAt.getTime();
  expect(storyDeadline(viewer, story, owner, access, expires - 1)).toBe(expires);
  expect(storyDeadline(viewer, story, owner, access, expires)).toBeNull();
  expect(storyDeadline(viewer, story, owner, access, expires + 1000)).toBeNull();
  expect(storyDeadline(owner, story, owner, access, expires + 1000)).toBe(story.deleteAt.getTime());
  for (const gate of [{ blocked: true }, { excluded: true }, { profileVisible: false }]) {
    expect(storyDeadline(viewer, story, owner, { ...access, ...gate }, expires - 1)).toBeNull();
  }
  const close = { ...story, audience: 'CLOSE_FRIENDS' as const };
  expect(storyDeadline(viewer, close, owner, access, expires - 1)).toBeNull();
  expect(storyDeadline(viewer, close, owner, { ...access, closeFriends: true }, expires - 1)).toBe(
    expires,
  );
});
