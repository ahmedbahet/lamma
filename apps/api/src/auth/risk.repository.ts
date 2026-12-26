import { randomUUIDv7 } from 'node:crypto';
import type { database, Session } from '@lamma/database';
import { recordAccountSignal } from '../safety/risk-signals.repository';
export interface Budget {
  action: string;
  subjectHash: string;
  limit: number;
  deviceLimit: number;
  windowMs: number;
  accountScoped?: boolean;
}
export class RiskRepository {
  constructor(private readonly db: ReturnType<typeof database>) {}
  async reserve(s: Session, budget: Budget) {
    const { action, subjectHash, deviceLimit, limit, windowMs } = budget;
    const { deviceHash, userId } = s;
    const reservation = await this.db.$transaction(async (tx) => {
      // The second lock depends on the first, preserving device-before-subject ordering.
      await tx.$queryRaw`
        WITH device_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${action + ':device:' + deviceHash}, 0))
        ), subject_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${action + ':subject:' + subjectHash}, 0))
          FROM device_lock
        )
        SELECT 1 FROM subject_lock`;
      // A separate statement takes a fresh snapshot after a contended lock is granted.
      const since = new Date(Date.now() - windowMs);
      const [row] = await tx.$queryRaw<{ id: string | null; count: number }[]>`
        WITH budget_counts AS (
          SELECT
            (SELECT count(*)::int FROM security_events
             WHERE action = ${action} AND subject_hash = ${subjectHash} AND occurred_at > ${since}) AS subject_count,
            (SELECT count(*)::int FROM security_events
             WHERE action = ${action} AND device_hash = ${deviceHash} AND occurred_at > ${since}) AS device_count
        ), reserved AS (
          INSERT INTO security_events (id, action, user_id, subject_hash, device_hash)
          SELECT ${randomUUIDv7()}::uuid, ${action}, ${userId}::uuid, ${subjectHash}, ${deviceHash}
          FROM budget_counts WHERE subject_count < ${limit} AND device_count < ${deviceLimit}
          RETURNING id
        )
        SELECT subject_count AS count, (SELECT id FROM reserved) AS id FROM budget_counts`;
      if (!row) throw Error('UNAVAILABLE');
      if (!row.id) {
        const count = row.count;
        if (userId && budget.accountScoped && count >= limit) {
          await recordAccountSignal(tx, userId, 'RATE_LIMIT', count);
        }
        return null;
      }
      return { id: row.id };
    });
    if (!reservation) throw Error('RATE_LIMITED');
    return reservation;
  }
  // A pending password comparison counts as a failure until proven successful.
  success(id: string) {
    return this.db.securityEvent.update({ where: { id }, data: { action: 'password_accepted' } });
  }
}
