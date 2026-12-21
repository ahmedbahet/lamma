import {
  events,
  loginEvent,
  notificationRequest,
  notificationCreated,
  categories,
} from '@lamma/event-contracts';
import { defaults, preferences, type Preferences } from '@lamma/validation';
import { allows, mayUseFeature, ownsResource } from '@lamma/permissions';
import type { Transaction, database } from '@lamma/database';
import type { Providers } from './providers';
import { currentChatRecipient } from './chat-delivery';

export function eligible(p: Preferences, category: string, conversationId?: string | null) {
  return (
    category === 'security' ||
    (!p.disabled.some((c) => c === category) &&
      (!conversationId || !p.mutedConversations.includes(conversationId)))
  );
}
export function quietUntil(p: Preferences, now: Date) {
  if (!p.quiet) return now;
  const { start, end } = p.quiet;
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (!(start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end))
    return now;
  const due = new Date(now);
  due.setUTCMinutes(due.getUTCMinutes() + ((end - minutes + 1440) % 1440), 0, 0);
  return due;
}
async function permitted(
  tx: Transaction,
  userId: string,
  category: string,
  actorId?: string | null,
  conversationId?: string | null,
) {
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    include: { notificationPreferences: true },
  });
  const p = preferences.parse(user.notificationPreferences?.settings ?? defaults);
  if (!eligible(p, category, conversationId) || !['RESTRICTED', 'ACTIVE'].includes(user.state))
    return;
  if (category !== 'security' && !mayUseFeature(user, 'notify')) return;
  if (category === 'messaging' && conversationId && actorId) {
    const member = await currentChatRecipient(tx, userId, conversationId, actorId);
    const now = new Date();
    if (
      !member ||
      member.preference?.muted ||
      (member.preference?.mutedUntil && member.preference.mutedUntil > now) ||
      ['DECLINED', 'REPORTED'].includes(member.conversation.request?.status ?? '')
    )
      return;
  }
  if (actorId) {
    const actor = await tx.user.findUnique({ where: { id: actorId }, select: { state: true } });
    if (actor?.state === 'DELETION_PENDING' || actor?.state === 'DELETED') return;
    const blocked = !!(await tx.userBlock.findFirst({
      where: {
        OR: [
          { ownerId: actorId, targetId: userId },
          { ownerId: userId, targetId: actorId },
        ],
      },
    }));
    const muted = !!(await tx.userMute.findFirst({
      where: { ownerId: userId, targetId: actorId },
    }));
    if (!allows(user, 'notify', { ownerId: actorId, muted, blocked })) return;
  }
  return p;
}
type Source = {
  id: string;
  eventType: string;
  aggregateId: string;
  occurredAt: Date;
  schemaVersion: number;
  correlationId: string;
  payload: unknown;
};
export async function materialize(tx: Transaction, row: Source) {
  const {
    id,
    occurredAt,
    aggregateId: userId,
    eventType,
    correlationId,
    schemaVersion,
    payload,
  } = row;
  const raw = {
    eventId: id,
    occurredAt: occurredAt.toISOString(),
    aggregateId: userId,
    eventType,
    correlationId,
    schemaVersion,
    payload,
  };
  const login = eventType === events.newLogin;
  if (login) loginEvent.parse(raw);
  const request = login ? undefined : notificationRequest.parse(raw).payload;
  const category = request?.category ?? 'security';
  const expiresAt = request ? new Date(request.expiresAt) : new Date(+occurredAt + 30 * 86400000);
  const now = new Date();
  if (expiresAt <= now) return;
  const p = await permitted(tx, userId, category, request?.actorId, request?.conversationId);
  if (!p) return;
  const dueAt = quietUntil(p, now);
  const devices = p.push
    ? await tx.pushSubscription.findMany({ where: { userId }, select: { id: true } })
    : [];
  const targets = [
    { channel: 'socket', target: userId },
    ...devices.map((d) => ({ channel: 'push', target: d.id })),
    ...(p.email ? [{ channel: 'email', target: userId }] : []),
  ];
  await tx.notification.create({
    data: {
      sourceId: id,
      userId,
      category,
      kind: login ? 'login' : 'update',
      actorId: request?.actorId,
      conversationId: request?.conversationId,
      expiresAt,
      deliveries: { create: targets.map((t) => ({ ...t, dueAt })) },
    },
  });
}
type DB = ReturnType<typeof database>;
export async function dispatch(db: DB, id: string, providers: Providers) {
  return db.$transaction(
    async (tx) => {
      const first = await tx.notificationDelivery.findUnique({
        where: { id },
        select: { notification: { select: { userId: true } } },
      });
      if (!first) return;
      const { userId } = first.notification;
      await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;
      const d = await tx.notificationDelivery.findUnique({
        where: { id },
        include: { notification: true },
      });
      if (!d) return;
      const n = d.notification,
        now = new Date();
      if (d.state !== 'pending' || d.dueAt > now || !ownsResource(userId, n.userId)) return;
      const finish = (sent = false) =>
        tx.notificationDelivery.update({
          where: { id },
          data: { state: sent ? 'sent' : 'skipped', sentAt: sent ? now : null },
        });
      if (
        n.expiresAt <= now ||
        n.clearedAt ||
        n.readAt ||
        !categories.some((c) => c === n.category)
      )
        return finish();
      const p = await permitted(tx, userId, n.category, n.actorId, n.conversationId);
      if (!p) return finish();
      const dueAt = quietUntil(p, now);
      if (dueAt > now) return tx.notificationDelivery.update({ where: { id }, data: { dueAt } });
      if (d.channel === 'socket') {
        const event = notificationCreated.parse({
          eventType: events.notificationCreated,
          eventId: id,
          aggregateId: userId,
          correlationId: n.sourceId,
          occurredAt: now.toISOString(),
          schemaVersion: 1,
          payload: { id: n.id },
        });
        await tx.outboxEvent.create({
          data: {
            id,
            eventType: event.eventType,
            aggregateId: userId,
            correlationId: n.sourceId,
            schemaVersion: 1,
            payload: event.payload,
          },
        });
      } else {
        const recent = await tx.notificationDelivery.count({
          where: {
            channel: d.channel,
            target: d.target,
            state: 'sent',
            sentAt: { gt: new Date(+now - 3600000) },
            notification: { userId },
          },
        });
        if (recent >= 10) return finish();
        if (d.channel === 'email') {
          if (!p.email || !providers.email) return finish();
          const email = await tx.authIdentity.findFirst({
            where: { userId, kind: 'email', verifiedAt: { not: null } },
          });
          if (!email) return finish();
          await providers.email.send(email.value, id);
        } else {
          if (!p.push || !providers.push) return finish();
          const device = await tx.pushSubscription.findFirst({ where: { userId, id: d.target } });
          if (!device) return finish();
          const result = await providers.push.send(
            device,
            id,
            Math.ceil((+n.expiresAt - +now) / 1000),
          );
          if (result === 'gone') {
            await tx.pushSubscription.deleteMany({ where: { userId, id: d.target } });
            return finish();
          }
        }
      }
      return finish(true);
    },
    { timeout: 12000, maxWait: 3000 },
  );
}
