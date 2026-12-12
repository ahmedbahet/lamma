import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { matchmakingCreate, matchmakingTicket } from '@lamma/validation';
import { queueKey } from './matchmaking.repository';

it('partitions casual queues by region and game', () => {
  const input = matchmakingCreate.parse({ requestId: randomUUIDv7(), slug: 'xo', region: 'eg' });
  expect(queueKey(input)).not.toBe(queueKey({ ...input, region: 'mena' }));
  expect(queueKey(input)).not.toBe(queueKey({ ...input, slug: 'quick-reflex' }));
  expect(matchmakingCreate.safeParse({ ...input, slug: 'compatibility' }).success).toBe(false);
  expect(matchmakingCreate.safeParse({ ...input, region: 'invalid' }).success).toBe(false);
});

it('keeps user identities off the ticket response contract', () => {
  const id = randomUUIDv7();
  const response = {
    id,
    slug: 'xo',
    region: 'eg',
    status: 'WAITING',
    expiresAt: new Date().toISOString(),
    roomId: null,
  };
  expect(matchmakingTicket.parse(response)).toEqual(response);
  expect(matchmakingTicket.safeParse({ ...response, userId: id }).success).toBe(false);
});
