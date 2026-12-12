import { expect, it } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { createGroupChat, messagePageQuery, openDirectChat } from './messaging';
import { chatSearchQuery, forwardMessage, messageSend } from './messaging';

it('validates forward and backward recovery independently and caps a page at fifty', () => {
  expect(messagePageQuery.parse({ after: '0' })).toEqual({ after: 0, limit: 50 });
  expect(messagePageQuery.parse({ before: '52', limit: '4' })).toEqual({ before: 52, limit: 4 });
  for (const query of [{ limit: 51 }, { after: -1 }, { before: 0 }, { after: 0, before: 4 }]) {
    expect(messagePageQuery.safeParse(query).success).toBe(false);
  }
});

it('allows only a bounded initial text and an idempotency key on a request', () => {
  const initial = { clientId: randomUUIDv7(), text: 'x'.repeat(500) };
  const userId = randomUUIDv7();
  expect(openDirectChat.safeParse({ userId, initial }).success).toBe(true);
  expect(
    openDirectChat.safeParse({ userId, initial: { ...initial, text: initial.text + 'x' } }).success,
  ).toBe(false);
  expect(
    openDirectChat.safeParse({ userId, initial: { ...initial, replyToId: randomUUIDv7() } })
      .success,
  ).toBe(false);
});

it('reserves one of the hundred group places for the owner and rejects duplicate invitees', () => {
  const memberIds = Array.from({ length: 99 }, () => randomUUIDv7());
  const input = { clientId: randomUUIDv7(), name: 'Synthetic', memberIds };
  expect(createGroupChat.safeParse(input).success).toBe(true);
  expect(
    createGroupChat.safeParse({ ...input, memberIds: [...memberIds, randomUUIDv7()] }).success,
  ).toBe(false);
  expect(
    createGroupChat.safeParse({ ...input, memberIds: [memberIds[0], memberIds[0]] }).success,
  ).toBe(false);
});

it('keeps typed sends mutually exclusive and bounds conversation searches', () => {
  const clientId = randomUUIDv7();
  expect(messageSend.safeParse({ clientId, inviteRoomId: randomUUIDv7() }).success).toBe(true);
  expect(
    messageSend.safeParse({ clientId, attachmentId: randomUUIDv7(), inviteRoomId: randomUUIDv7() })
      .success,
  ).toBe(false);
  expect(
    forwardMessage.safeParse({ clientId, destinationId: randomUUIDv7(), text: 'injected' }).success,
  ).toBe(false);
  expect(chatSearchQuery.safeParse({ query: 'x'.repeat(101) }).success).toBe(false);
});
