import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { canJoinCallMedia } from '@lamma/permissions';
import { callStart } from '@lamma/validation';
import { callRingMs, effectiveCallState } from './calls.repository';

it('limits calls to the initiator and seven distinct invitees', () => {
  const input = {
    clientId: randomUUIDv7(),
    mode: 'VIDEO',
    invitees: Array.from({ length: 7 }, () => randomUUIDv7()),
  };
  expect(callStart.safeParse(input).success).toBe(true);
  expect(
    callStart.safeParse({ ...input, invitees: [...input.invitees, randomUUIDv7()] }).success,
  ).toBe(false);
  expect(
    callStart.safeParse({ ...input, invitees: [input.invitees[0], input.invitees[0]] }).success,
  ).toBe(false);
});

it('requires explicit acceptance for media and expires ringing at the server deadline', () => {
  const ringUntil = new Date(100000 + callRingMs);
  expect(callRingMs).toBe(30000);
  expect(effectiveCallState('RINGING', ringUntil, +ringUntil - 1)).toBe('RINGING');
  expect(effectiveCallState('RINGING', ringUntil, +ringUntil)).toBe('MISSED');
  expect(effectiveCallState('ACTIVE', ringUntil, +ringUntil)).toBe('ACTIVE');
  expect(canJoinCallMedia('RINGING', 'ACCEPTED')).toBe(false);
  expect(canJoinCallMedia('ACTIVE', 'INVITED')).toBe(false);
  expect(canJoinCallMedia('ACTIVE', 'ACCEPTED')).toBe(true);
  expect(canJoinCallMedia('ENDED', 'ACCEPTED')).toBe(false);
});
