import { expect, it, vi } from 'vitest';
import { nextModerationState, requireModerationAccess } from './moderation-policy';
import { affectedGameAccount, appealModerationDecision, moderationEvidence } from './moderation.repository';
import type { Transaction } from '@lamma/database';

it('requires triage and review before a decision and reopens an appeal for review', () => {
  expect(() => nextModerationState('SUBMITTED', 'resolve')).toThrow('CONFLICT');
  expect(nextModerationState('SUBMITTED', 'triage')).toBe('TRIAGED');
  expect(nextModerationState('TRIAGED', 'assign')).toBe('UNDER_REVIEW');
  expect(nextModerationState('UNDER_REVIEW', 'resolve')).toBe('RESOLVED');
  expect(nextModerationState('RESOLVED', 'appeal')).toBe('APPEALED');
  expect(nextModerationState('APPEALED', 'assign')).toBe('UNDER_REVIEW');
});

it('uses the captured registered seat in the evidence round and rejects unresolved or relinked seats', async () => {
  const mapping = vi.fn().mockResolvedValue({ targetSeatId: 'seat', targetAccountId: 'account' });
  const seat = vi.fn().mockResolvedValue({ userId: 'account' });
  const account = vi.fn().mockResolvedValue({ id: 'account' });
  const tx = {
    visibleGameReport: { findFirst: mapping },
    gameRound: { findUnique: vi.fn().mockResolvedValue({ matchId: 'match' }) },
    gameMatch: { findUnique: vi.fn().mockResolvedValue({ roomId: 'room' }) },
    gameRoomMember: { findFirst: seat },
    user: { findFirst: account },
  } as unknown as Transaction;
  await expect(affectedGameAccount(tx, 'game_visible', 'report', 'round')).resolves.toBe('account');
  expect(mapping).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'report', roundId: 'round' } }));
  expect(seat).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'seat', roomId: 'room', guestId: null, userId: 'account' },
  }));
  account.mockResolvedValue(null);
  await expect(affectedGameAccount(tx, 'game_visible', 'report', 'round')).resolves.toBeNull();
  seat.mockResolvedValue(null);
  await expect(affectedGameAccount(tx, 'game_visible', 'report', 'round')).resolves.toBeNull();
  mapping.mockResolvedValue({ targetSeatId: null, targetAccountId: null });
  await expect(affectedGameAccount(tx, 'game_visible', 'legacy-report', 'round')).resolves.toBeNull();
});

it('does not look up a case or audit an appeal for someone else’s decision', async () => {
  const lock = vi.fn();
  const findFirst = vi.fn().mockResolvedValue(null);
  const tx = { moderationDecision: { findFirst }, $queryRaw: lock } as unknown as Transaction;
  await expect(appealModerationDecision(tx, 'other-account', 'decision', {
    requestId: 'request', reason: 'Synthetic explanation',
  })).rejects.toThrow('NOT_FOUND');
  expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'decision', subjectUserId: 'other-account', enforcement: { isNot: null } },
  }));
  expect(lock).not.toHaveBeenCalled();
});

it('denies an unassigned reviewer before returning any evidence', async () => {
  const audit = vi.fn();
  const tx = {
    user: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'staff', state: 'ACTIVE', restrictedFeatures: [] }) },
    session: { findFirst: vi.fn().mockResolvedValue({ moderationGrant: { role: 'moderator', mfaAt: new Date() } }) },
    $queryRaw: vi.fn(),
    moderationCase: { findFirst: vi.fn().mockResolvedValue(null) },
    moderationAuditLog: { create: audit },
  } as unknown as Transaction;
  await expect(moderationEvidence(tx, 'staff', 'session', 'case')).rejects.toThrow('NOT_FOUND');
  expect(audit).not.toHaveBeenCalled();
});

it('requires an active session and fresh moderator MFA', () => {
  const actor = { id: 'staff', state: 'ACTIVE' as const, restrictedFeatures: [] };
  const now = new Date('2026-12-01T00:15:00Z');
  const grant = { role: 'moderator' as const, mfaAt: new Date('2026-12-01T00:10:00Z') };
  expect(() => requireModerationAccess(actor, grant, true, 'case', now)).not.toThrow();
  expect(() => requireModerationAccess(actor, grant, false, 'case', now)).toThrow('DENIED');
  expect(() => requireModerationAccess(actor, { ...grant, mfaAt: new Date(0) }, true, 'case', now)).toThrow('DENIED');
  expect(() => requireModerationAccess(actor, null, true, 'case', now)).toThrow('DENIED');
});
