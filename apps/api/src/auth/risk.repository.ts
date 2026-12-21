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
      // Consistent order prevents lock inversion when two devices share a subject.
      for (const key of [action + ':device:' + deviceHash, action + ':subject:' + subjectHash]) {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
      }
      const occurredAt = { gt: new Date(Date.now() - windowMs) };
      const count = await tx.securityEvent.count({ where: { action, subjectHash, occurredAt } });
      const device = await tx.securityEvent.count({ where: { action, deviceHash, occurredAt } });
      if (count >= limit || device >= deviceLimit) {
        if (userId && budget.accountScoped && count >= limit) {
          await recordAccountSignal(tx, userId, 'RATE_LIMIT', count);
        }
        return null;
      }
      return tx.securityEvent.create({
        data: { action, userId, subjectHash, deviceHash },
        select: { id: true },
      });
    });
    if (!reservation) throw Error('RATE_LIMITED');
    return reservation;
  }
  // A pending password comparison counts as a failure until proven successful.
  success(id: string) {
    return this.db.securityEvent.update({ where: { id }, data: { action: 'password_accepted' } });
  }
}
