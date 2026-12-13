import type { Transaction } from '@lamma/database';
import { readStory } from './stories.repository';

export async function storySequence(db: Transaction, viewer: string, id: string) {
  const { card } = await readStory(db, viewer, id);
  const now = new Date();
  if (now >= new Date(card.expiresAt)) return [id];
  const rows = await db.story.findMany({
    where: { ownerId: card.owner.id, expiresAt: { gt: now }, deletedAt: null },
    orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
    take: 20,
    select: { id: true },
  });
  const eligible = await Promise.all(
    rows.map(async (row) => {
      try {
        await readStory(db, viewer, row.id);
        return row.id;
      } catch (error) {
        if (error instanceof Error && error.message === 'NOT_FOUND') return null;
        throw error;
      }
    }),
  );
  return eligible.filter((id) => id !== null);
}
