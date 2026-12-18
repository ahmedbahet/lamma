import { experienceLevel } from '@lamma/config';
import type { Transaction } from '@lamma/database';

export async function experience(tx: Transaction, userId: string, previousXp?: number) {
  const [{ _sum }, legacy] = await Promise.all([
    tx.xpEvent.aggregate({ where: { userId }, _sum: { amount: true } }),
    previousXp === undefined
      ? tx.userStatistics.findUnique({ where: { userId }, select: { xp: true } })
      : null,
  ]);
  return experienceLevel((_sum.amount ?? 0) + (previousXp ?? legacy?.xp ?? 0));
}
