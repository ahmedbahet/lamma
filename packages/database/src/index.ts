import { PrismaClient, type Prisma } from './generated/client';
export type { Session, AccountState, VerificationPurpose } from './generated/client';
export type Transaction = Prisma.TransactionClient;
export async function questionContent(
  tx: Transaction,
  definitionId: string,
  slug: string,
  production: boolean,
) {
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
export function database(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL required');
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5000 }),
  });
}
