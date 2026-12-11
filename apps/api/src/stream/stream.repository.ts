import { mayUseFeature, ownsResource } from '@lamma/permissions';
import { syncPage } from '@lamma/validation';
import type { Transaction } from '@lamma/database';
export async function sync(db: Transaction, id: string, since: number) {
  const actor = await db.user.findUniqueOrThrow({ where: { id } });
  if (!mayUseFeature(actor, 'realtime')) throw Error('DENIED');
  const rows = await db.userEvent.findMany({
    where: { userId: id, sequence: { gt: since } },
    orderBy: { sequence: 'asc' },
    take: 51,
  });
  const page = syncPage.parse({
    events: rows.slice(0, 50).map((r) => r.envelope),
    nextCursor: rows.length > 50 ? rows[49]!.sequence : null,
  });
  if (page.events.some((e) => !ownsResource(id, e.aggregateId))) throw Error('DENIED');
  return page;
}
