import type { Transaction } from '@lamma/database';

const windowMs = 60 * 60 * 1000;

export async function recordAccountSignal(
  tx: Transaction, subjectId: string, kind: 'RATE_LIMIT' | 'DUPLICATE_PUBLIC_CONTENT',
  sampleSize: number, now = Date.now(),
) {
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  await tx.riskSignal.createMany({
    data: [{ subjectId, kind, sampleSize, windowStart }],
    skipDuplicates: true,
  });
}
