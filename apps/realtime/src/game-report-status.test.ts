import { expect, it, vi } from 'vitest';
import type { database } from '@lamma/database';
import { gameReportStatusForSeat } from './game-report-status';

it('withholds all report outcomes until the round ends', async () => {
  const find = vi.fn();
  const db = { gameRound: { findUnique: vi.fn().mockResolvedValue({ id: 'round', endedAt: null }) },
    visibleGameReport: { findFirst: find } } as unknown as ReturnType<typeof database>;
  expect(await gameReportStatusForSeat(db, { matchId: 'match', round: 1, reportId: 'report', reporterId: 'user', guestSeatId: null })).toBe('pending');
  expect(find).not.toHaveBeenCalled();
});

it('confirms only a report owned by the authenticated seat and requested round', async () => {
  const find = vi.fn().mockResolvedValue({ id: 'report' });
  const db = { gameRound: { findUnique: vi.fn().mockResolvedValue({ id: 'round', endedAt: new Date() }) },
    visibleGameReport: { findFirst: find } } as unknown as ReturnType<typeof database>;
  expect(await gameReportStatusForSeat(db, { matchId: 'match', round: 1, reportId: 'report', reporterId: null, guestSeatId: 'guest-seat' })).toBe('recorded');
  expect(find).toHaveBeenCalledWith({ where: { id: 'report', roundId: 'round', reporterId: null, guestSeatId: 'guest-seat' }, select: { id: true } });
  find.mockResolvedValue(null);
  expect(await gameReportStatusForSeat(db, { matchId: 'match', round: 1, reportId: 'other', reporterId: null, guestSeatId: 'guest-seat' })).toBe('not_recorded');
});
