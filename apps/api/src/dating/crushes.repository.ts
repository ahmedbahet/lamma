import type { Transaction } from '@lamma/database';
import type { DatingCrushInput } from '@lamma/validation';

const day = 86_400_000;
const dailySelections = 10;

export async function crushSlots(db: Transaction, actorId: string, optedInAt: Date) {
  const slots = await db.secretCrush.findMany({
    where: { actorId, updatedAt: { gte: optedInAt } },
    select: { slot: true },
    orderBy: { slot: 'asc' },
  });
  return slots.map(({ slot }) => slot);
}

export async function updateCrushSlot(
  db: Transaction,
  actorId: string,
  input: DatingCrushInput,
  optedInAt: Date,
  fingerprint: string,
) {
  const { requestId, slot } = input;
  const targetId = input.action === 'SET' ? input.targetId : null;
  const intent = await db.secretCrushIntent.findUnique({
    where: { actorId_requestId: { actorId, requestId } },
  });
  if (intent) {
    if (intent.fingerprint !== fingerprint) throw Error('IDEMPOTENCY_CONFLICT');
    return false;
  }
  const now = new Date();
  if (targetId) {
    const spent = await db.secretCrushIntent.count({
      where: {
        actorId,
        selection: true,
        createdAt: { gt: new Date(now.getTime() - day) },
      },
    });
    if (spent >= dailySelections) throw Error('RATE_LIMITED');
  }
  await db.secretCrushIntent.create({
    data: { actorId, requestId, fingerprint, selection: targetId !== null, createdAt: now },
  });
  if (!targetId) {
    await db.secretCrush.deleteMany({ where: { actorId, slot } });
    return false;
  }
  await db.secretCrush.deleteMany({ where: { actorId, updatedAt: { lt: optedInAt } } });
  const existing = await db.secretCrush.findUnique({
    where: { actorId_targetId: { actorId, targetId } },
  });
  if (existing && existing.slot !== slot) throw Error('CONFLICT');
  await db.secretCrush.upsert({
    where: { actorId_slot: { actorId, slot } },
    create: { actorId, slot, targetId, updatedAt: now },
    update: { targetId, updatedAt: now },
  });
  const rows = await db.$queryRaw<{ mutual: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM secret_crushes c
      JOIN dating_enrollments a ON a.user_id = c.actor_id
      JOIN dating_enrollments b ON b.user_id = c.target_id
      WHERE c.actor_id = ${targetId}::uuid AND c.target_id = ${actorId}::uuid
        AND c.updated_at >= greatest(a.opted_in_at, b.opted_in_at)
    ) AS mutual
  `;
  return rows[0]?.mutual ?? false;
}
