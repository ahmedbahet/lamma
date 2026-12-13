import type { Transaction } from '@lamma/database';
import { events, gameEvents } from '@lamma/event-contracts';
import { matchResults } from '@lamma/validation';

export async function projectGameActivity(
  tx: Transaction,
  type: string,
  aggregateId: string,
  occurredAt: Date,
) {
  if (type !== events.publicGameRoomOpened && type !== gameEvents.finished) return;
  const finished = type === gameEvents.finished;
  const match = finished
    ? await tx.gameMatch.findFirst({ where: { id: aggregateId, phase: 'RESULTS_PERSISTED' } })
    : null;
  if (finished && !match) return;
  const roomId = match?.roomId ?? aggregateId;
  const room = await tx.gameRoom.findFirst({ where: { id: roomId, kind: 'PUBLIC_CASUAL' } });
  if (!room) return;
  const result = match ? await tx.gameResult.findUnique({ where: { matchId: match.id } }) : null;
  const scored = matchResults.safeParse(result?.result);
  if (finished && (!scored.success || scored.data.compatibility || scored.data.unscored)) return;
  const scores = scored.success ? Object.keys(scored.data.scores) : [];
  const actors = finished
    ? await tx.gameRoomMember.findMany({
        where: { id: { in: scores }, roomId, userId: { not: null }, kicked: false },
        select: { userId: true },
      })
    : [{ userId: room.creatorId }];
  const ids = actors.flatMap(({ userId }) => (userId ? [userId] : []));
  const eligible = await tx.user.findMany({
    where: { id: { in: ids }, state: { in: ['ACTIVE', 'RESTRICTED'] } },
    select: { id: true },
  });
  await tx.activityEvent.createMany({
    data: eligible.map(({ id: actorId }) => ({
      actorId,
      roomId,
      occurredAt,
      kind: finished ? 'GAME_COMPLETED' : 'PUBLIC_ROOM_OPENED',
    })),
    skipDuplicates: true,
  });
}
