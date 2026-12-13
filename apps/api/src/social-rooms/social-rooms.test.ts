import { expect, it } from 'vitest';
import { canAccessSocialRoom, canModerateRoomMember } from '@lamma/permissions';
import { socialRoomAction, socialRoomCreate } from '@lamma/validation';
import { roomActivitySubmit } from '@lamma/event-contracts';
import { randomUUIDv7 } from 'node:crypto';
import { eligibleRoomAdult } from './social-rooms.policy';

it('validates only bounded text, known reactions or a scoped game reference for room activity', () => {
  const ids = { roomId: randomUUIDv7(), clientId: randomUUIDv7() };
  expect(
    roomActivitySubmit.safeParse({ ...ids, content: { kind: 'TEXT', text: ' ' } }).success,
  ).toBe(false);
  expect(
    roomActivitySubmit.safeParse({ ...ids, content: { kind: 'REACTION', reaction: '👏' } }).success,
  ).toBe(true);
  expect(
    roomActivitySubmit.safeParse({
      ...ids,
      content: { kind: 'GAME_INVITE', gameRoomId: randomUUIDv7(), code: 'private' },
    }).success,
  ).toBe(false);
  expect(
    roomActivitySubmit.safeParse({ ...ids, content: { kind: 'TEXT', text: 'x'.repeat(501) } })
      .success,
  ).toBe(false);
});

it('limits moderation by role and provides no remote device activation action', () => {
  expect(canModerateRoomMember('HOST', 'CO_HOST')).toBe(true);
  expect(canModerateRoomMember('CO_HOST', 'HOST')).toBe(false);
  expect(canModerateRoomMember('MODERATOR', 'MODERATOR')).toBe(false);
  expect(canModerateRoomMember('MODERATOR', 'SPEAKER')).toBe(true);
  expect(canModerateRoomMember('LISTENER', 'LISTENER')).toBe(false);
  const userId = randomUUIDv7();
  expect(socialRoomAction.safeParse({ op: 'mute', userId }).success).toBe(true);
  expect(socialRoomAction.safeParse({ op: 'unmute', userId }).success).toBe(false);
  expect(socialRoomAction.safeParse({ op: 'enableCamera', userId }).success).toBe(false);
});

it('evaluates adult eligibility on the UTC birthday and honors account restrictions', () => {
  const actor = {
    state: 'ACTIVE',
    restrictedFeatures: [],
    profile: { birthDate: new Date('2008-12-13') },
  };
  expect(eligibleRoomAdult(actor, new Date('2026-12-12T23:59:59Z'))).toBe(false);
  expect(eligibleRoomAdult(actor, new Date('2026-12-13T00:00:00Z'))).toBe(true);
  expect(
    eligibleRoomAdult(
      { ...actor, state: 'RESTRICTED', restrictedFeatures: ['voice_rooms'] },
      new Date('2026-12-13'),
    ),
  ).toBe(false);
});

it('requires invitation, friendship or membership per room type and always checks bans and blocks', () => {
  const actor = { id: 'viewer', state: 'ACTIVE', restrictedFeatures: [] };
  const room = { ownerId: 'host', kind: 'PUBLIC', blocked: false, banned: false };
  const facts = { adult: true, friends: false, invited: false, community: false, dating: false };
  expect(canAccessSocialRoom(actor, room, facts)).toBe(true);
  expect(canAccessSocialRoom(actor, { ...room, kind: 'PRIVATE' }, facts)).toBe(false);
  expect(
    canAccessSocialRoom(actor, { ...room, kind: 'PRIVATE' }, { ...facts, invited: true }),
  ).toBe(true);
  expect(
    canAccessSocialRoom(actor, { ...room, kind: 'FRIENDS' }, { ...facts, friends: true }),
  ).toBe(true);
  expect(
    canAccessSocialRoom(actor, { ...room, kind: 'UNIVERSITY' }, { ...facts, community: true }),
  ).toBe(true);
  expect(canAccessSocialRoom(actor, { ...room, kind: 'SPEED_DATING' }, facts)).toBe(false);
  expect(canAccessSocialRoom(actor, { ...room, blocked: true }, facts)).toBe(false);
  expect(canAccessSocialRoom(actor, { ...room, banned: true }, facts)).toBe(false);
});

it('requires scoped room inputs and enforces room text limits', () => {
  const input = {
    clientId: randomUUIDv7(),
    kind: 'COMMUNITY',
    title: 'Fixture room',
    description: '',
    language: 'ar-EG',
  };
  expect(socialRoomCreate.safeParse(input).success).toBe(false);
  expect(socialRoomCreate.safeParse({ ...input, communityId: randomUUIDv7() }).success).toBe(true);
  expect(
    socialRoomCreate.safeParse({ ...input, kind: 'PUBLIC', title: 'a'.repeat(81) }).success,
  ).toBe(false);
  expect(socialRoomCreate.safeParse({ ...input, kind: 'SCHEDULED' }).success).toBe(false);
});
