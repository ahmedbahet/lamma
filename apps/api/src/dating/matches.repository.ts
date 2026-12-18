import { randomUUIDv7 } from 'node:crypto';
import type { Transaction } from '@lamma/database';
import { events, datingMatchNoticeSource } from '@lamma/event-contracts';
import type { DatingInteractionInput, PageQuery } from '@lamma/validation';
import { lockFriendPair, pair } from '../friendships/friendships.repository';

export async function lockDatingPair(db: Transaction, actorId: string, targetId: string) {
  const ids = pair(actorId, targetId);
  await lockFriendPair(db, ids);
  await db.$queryRaw`SELECT id FROM users WHERE id IN (${ids.lowId}::uuid,${ids.highId}::uuid) ORDER BY id FOR UPDATE`;
  return ids;
}

export async function registerInteraction(
  db: Transaction,
  actorId: string,
  input: DatingInteractionInput,
) {
  const { targetId, action: kind, requestId } = input;
  const intent = await db.datingInteractionIntent.findUnique({
    where: { actorId_requestId: { actorId, requestId } },
  });
  if (intent) {
    if (intent.kind !== kind || intent.targetId !== targetId) throw Error('IDEMPOTENCY_CONFLICT');
    return false;
  }
  await db.datingInteractionIntent.create({ data: { actorId, requestId, targetId, kind } });
  if (
    await db.datingMatch.findUnique({
      where: { lowId_highId: pair(actorId, targetId) },
      select: { id: true },
    })
  )
    return false;
  const updatedAt = new Date();
  await db.datingInteraction.upsert({
    where: { actorId_targetId: { actorId, targetId } },
    create: { actorId, targetId, kind, updatedAt },
    update: { kind, updatedAt },
  });
  if (kind !== 'LIKE') return false;
  const reciprocal = await db.$queryRaw<{ mutual: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM dating_interactions i
      JOIN dating_enrollments a ON a.user_id = i.actor_id
      JOIN dating_enrollments b ON b.user_id = i.target_id
      WHERE i.actor_id = ${targetId}::uuid AND i.target_id = ${actorId}::uuid AND i.kind = 'LIKE'
        AND i.updated_at >= greatest(a.opted_in_at, b.opted_in_at)
    ) AS mutual
  `;
  return reciprocal[0]?.mutual ?? false;
}

export async function createDatingMatch(
  db: Transaction,
  ids: ReturnType<typeof pair>,
  at = new Date(),
) {
  const id = randomUUIDv7();
  const result = await db.datingMatch.createMany({
    data: [{ id, ...ids, createdAt: at }],
    skipDuplicates: true,
  });
  if (!result.count) return;
  const payload = datingMatchNoticeSource.parse({ matchId: id });
  await db.outboxEvent.createMany({
    data: [ids.lowId, ids.highId].map((aggregateId) => ({
      aggregateId,
      correlationId: id,
      eventType: events.datingMatchNoticeRequested,
      schemaVersion: 1,
      payload,
    })),
  });
}

export type MatchRow = { id: string; partnerId: string; createdAt: Date; unread: boolean };

export function datingMatches(db: Transaction, userId: string, q: PageQuery, likesOnly: boolean) {
  return db.$queryRaw<MatchRow[]>`
    WITH owned AS (
      SELECT m.*, CASE WHEN m.low_id = ${userId}::uuid THEN m.high_id ELSE m.low_id END AS partner_id
      FROM dating_matches m
      WHERE (m.low_id = ${userId}::uuid OR m.high_id = ${userId}::uuid) AND m.closed_at IS NULL
        AND (${q.cursor ?? null}::uuid IS NULL OR m.id < ${q.cursor ?? null}::uuid)
    )
    SELECT m.id, m.partner_id AS "partnerId", m.created_at AS "createdAt",
      (n.user_id IS NOT NULL AND n.read_at IS NULL) AS unread
    FROM owned m
    JOIN dating_enrollments me ON me.user_id = ${userId}::uuid
    JOIN dating_enrollments other ON other.user_id = m.partner_id
    LEFT JOIN dating_match_notices n ON n.match_id = m.id AND n.user_id = me.user_id
    WHERE m.created_at >= greatest(me.opted_in_at, other.opted_in_at)
      AND (NOT ${likesOnly}::boolean OR (
        EXISTS (SELECT 1 FROM dating_interactions WHERE actor_id = m.low_id AND target_id = m.high_id AND kind = 'LIKE')
        AND EXISTS (SELECT 1 FROM dating_interactions WHERE actor_id = m.high_id AND target_id = m.low_id AND kind = 'LIKE')
      ))
    ORDER BY m.id DESC LIMIT ${q.limit + 1}
  `;
}

export function ownDatingMatch(db: Transaction, id: string, userId: string) {
  return db.datingMatch.findFirst({ where: { id, OR: [{ lowId: userId }, { highId: userId }] } });
}

export function datingPairMatch(db: Transaction, ids: ReturnType<typeof pair>) {
  return db.datingMatch.findUnique({
    where: { lowId_highId: ids },
    select: { id: true, closedAt: true },
  });
}

export function setDatingChatConsent(
  db: Transaction,
  matchId: string,
  low: boolean,
  at: Date | null,
) {
  return db.datingMatch.update({
    where: { id: matchId },
    data: low ? { lowChatAt: at } : { highChatAt: at },
  });
}

export function closeDatingMatch(db: Transaction, id: string) {
  return db.datingMatch.updateMany({
    where: { id, closedAt: null },
    data: { closedAt: new Date() },
  });
}

export function readDatingNotice(db: Transaction, matchId: string, userId: string) {
  return db.datingMatchNotice.updateMany({
    where: { matchId, userId, readAt: null },
    data: { readAt: new Date() },
  });
}
