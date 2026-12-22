import { channel } from 'node:diagnostics_channel';
import { PrismaClient, type Prisma } from './generated/client';
export type {
  Session,
  AccountState,
  VerificationPurpose,
  WalletCurrency,
  WalletReason,
} from './generated/client';
export type Transaction = Prisma.TransactionClient;
export async function questionContent(
  tx: Transaction,
  definitionId: string,
  slug: string,
  production: boolean,
): Promise<unknown[]> {
  if (slug === 'egyptian-challenge') {
    const definitions = await tx.gameDefinition.findMany({
      where: {
        enabled: true,
        slug: {
          in: ['egyptian-trivia', 'guess-emoji', 'riddles', 'would-you-rather', 'word-challenge'],
        },
      },
    });
    return Promise.all(
      definitions.map(async ({ id, slug }) => ({
        slug,
        content: await questionContent(tx, id, slug, production),
      })),
    );
  }
  const rows = await tx.questionBank.findMany({
    where: {
      definitionId,
      OR: production
        ? [{ status: 'approved' }]
        : [
            { status: 'approved' },
            {
              status: 'pending_review',
              OR: [
                { importKey: { startsWith: 'p06-' } },
                { importKey: { startsWith: 'p07-' } },
                { importKey: { startsWith: 'p09-' } },
              ],
              source: 'Synthetic test fixture',
            },
          ],
    },
    orderBy: { id: 'asc' },
  });
  const translations = await tx.questionTranslation.findMany({
    where: { questionId: { in: rows.map((q) => q.id) }, locale: 'ar-EG' },
  });
  const byId = new Map(translations.map((t) => [t.questionId, t.content]));
  return rows.flatMap((q) => {
    const content = byId.get(q.id);
    if (!content || typeof content !== 'object' || Array.isArray(content)) return [];
    if (production && ['egyptian-movies', 'football-quiz'].includes(slug) && !q.reviewedAt)
      return [];
    return [
      {
        ...content,
        source: q.source,
        reviewedAt: q.reviewedAt?.toISOString().slice(0, 10) ?? null,
      },
    ];
  });
}
import { PrismaPg } from '@prisma/adapter-pg';
export { registerDeletion } from './privacy-register';
export function database(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL required');
  const metrics = channel('lamma.business');
  const client = new PrismaClient({
    // No stdout logging. The counter never reads the query text or parameters.
    log: metrics.hasSubscribers ? [{ level: 'query', emit: 'event' }] : [],
    adapter: new PrismaPg({
      connectionString, connectionTimeoutMillis: 5000,
      // Keep a shared lease for the lifetime of every application pool connection.
      onConnect: process.env.NODE_ENV === 'production' ? undefined : async (client) => {
        const lock = await client.query('SELECT pg_try_advisory_lock_shared(1906, 1) AS held');
        if (!lock.rows[0]?.held) throw Error('PRIVACY_RESTORE_CLOSED');
        const gate = await client.query(`
          SELECT 1 FROM privacy_guard.control c
          JOIN public.privacy_snapshot_marker m USING (lineage, revision)
          WHERE c.seal IS NULL
        `);
        if (gate.rowCount !== 1) throw Error('PRIVACY_RESTORE_CLOSED');
      },
    }),
  });
  if (metrics.hasSubscribers) client.$on('query', () => metrics.publish('db_query'));
  return client;
}
