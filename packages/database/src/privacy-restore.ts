import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client';
import type { Transaction } from './index';

// Offline maintenance is confined to explicitly disposable local databases.
export async function isolatedRestore<T>(run: (tx: Transaction) => Promise<T>) {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(url.hostname) ||
      !/^\/lamma_p19_(privacy|restore)_[a-f0-9]{12}$/.test(url.pathname) || url.search ||
      process.env.PAYMENT_PROVIDER !== 'mock') throw Error('LOCAL_RESTORE_REQUIRED');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href, connectionTimeoutMillis: 5000 }) });
  try {
    return await db.$transaction(async tx => {
      const [lock] = await tx.$queryRaw<{ held: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(1906, 1) AS held
      `;
      if (!lock?.held) throw Error('STOP_APPLICATION_BEFORE_RESTORE');
      await tx.$executeRaw`LOCK TABLE privacy_guard.deletions, privacy_guard.control IN EXCLUSIVE MODE`;
      return run(tx);
    }, { timeout: 120000 });
  } finally {
    await db.$disconnect();
  }
}
