import { environment } from '@lamma/config';
import { ownsResource } from '@lamma/permissions';
import { defaults, inbox, noticeResult, preferences, type NoticeIntent } from '@lamma/validation';
import type { Transaction } from '@lamma/database';
function publicKey() {
  const env = environment('api');
  return env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT ? (env.VAPID_PUBLIC_KEY ?? null) : null;
}
export async function list(db: Transaction, userId: string, cursor?: string) {
  const where = { userId, clearedAt: null, expiresAt: { gt: new Date() } };
  const [rows, unread, pref] = await Promise.all([
    db.notification.findMany({
      where: { ...where, ...(cursor ? { id: { lt: cursor } } : {}) },
      take: 26,
      orderBy: { id: 'desc' },
    }),
    db.notification.count({ where: { ...where, readAt: null } }),
    db.notificationPreference.findUnique({ where: { userId } }),
  ]);
  const items = rows.slice(0, 25).map((row) => {
    if (!ownsResource(userId, row.userId)) throw Error('DENIED');
    return {
      id: row.id,
      category: row.category,
      kind: row.kind,
      createdAt: row.createdAt.toISOString(),
      read: !!row.readAt,
    };
  });
  return inbox.parse({
    items,
    nextCursor: rows.length > 25 ? items.at(-1)?.id : null,
    unread,
    preferences: pref?.settings ?? defaults,
    publicKey: publicKey(),
  });
}
export async function change(tx: Transaction, userId: string, intent: NoticeIntent) {
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;
  async function save(settings: ReturnType<typeof preferences.parse>) {
    await tx.notificationPreference.upsert({
      where: { userId },
      create: { userId, settings },
      update: { settings },
    });
  }
  if (intent.action === 'preferences') await save(intent.settings);
  else if (intent.action === 'subscribe' || intent.action === 'unsubscribe') {
    if (intent.action === 'subscribe') {
      if (!publicKey()) throw Error('DENIED');
      const { device } = intent;
      const prior = await tx.pushSubscription.findUnique({ where: { endpoint: device.endpoint } });
      if (prior && !ownsResource(userId, prior.userId)) throw Error('DENIED');
      await tx.pushSubscription.upsert({
        where: { endpoint: device.endpoint },
        create: { ...device, userId },
        update: { p256dh: device.p256dh, auth: device.auth },
      });
    } else await tx.pushSubscription.deleteMany({ where: { userId, endpoint: intent.endpoint } });
    const pref = await tx.notificationPreference.findUnique({ where: { userId } });
    await save({
      ...preferences.parse(pref?.settings ?? defaults),
      push: !!(await tx.pushSubscription.count({ where: { userId } })),
    });
  } else {
    const row = await tx.notification.findFirst({
      where: { id: intent.id, userId, expiresAt: { gt: new Date() } },
    });
    if (!row || !ownsResource(userId, row.userId)) throw Error('NOT_FOUND');
    const now = new Date();
    await tx.notification.update({
      where: { id: row.id },
      data: {
        readAt: row.readAt ?? now,
        ...(intent.action === 'clear' ? { clearedAt: row.clearedAt ?? now } : {}),
      },
    });
  }
  return noticeResult.parse({ ok: true });
}
