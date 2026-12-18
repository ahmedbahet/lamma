import { featureEnabled } from '@lamma/config';
import type { Transaction } from '@lamma/database';
import { mayUsePlusBenefit } from '@lamma/permissions';
import {
  plusBenefits,
  plusPlan,
  type PlusBenefit,
  type PlusPlan,
  type ChangeRenewal,
} from '@lamma/validation';

const day = 24 * 60 * 60 * 1000;
const graceDuration = 3 * day;

export function plusPeriodEnd(start: Date, plan: PlusPlan) {
  const end = new Date(start);
  const dayOfMonth = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + (plan === 'plus_monthly' ? 1 : 12));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(dayOfMonth, lastDay));
  return end;
}

async function lockSubscriber(tx: Transaction, userId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
}

export async function grantPlus(
  tx: Transaction,
  order: { id: string; userId: string; product: string },
  now: Date,
) {
  const plan = plusPlan.parse(order.product);
  await lockSubscriber(tx, order.userId);
  const subscription = await tx.subscription.upsert({
    where: { userId: order.userId },
    create: { userId: order.userId, plan },
    update: { plan, renewalFailedAt: null },
  });
  const latest = await tx.plusGrant.findFirst({
    where: { subscriptionId: subscription.id, revokedAt: null },
    orderBy: { endsAt: 'desc' },
  });
  const startsAt = latest && latest.endsAt > now ? latest.endsAt : now;
  await tx.plusGrant.create({
    data: {
      orderId: order.id,
      subscriptionId: subscription.id,
      startsAt,
      endsAt: plusPeriodEnd(startsAt, plan),
    },
  });
  await tx.subscriptionEvent.create({
    data: { subscriptionId: subscription.id, eventKey: 'paid:' + order.id, kind: 'PAID' },
  });
}

export async function recordFailedRenewal(
  tx: Transaction,
  order: { id: string; userId: string; product: string },
  now: Date,
) {
  await lockSubscriber(tx, order.userId);
  const subscription = await tx.subscription.findUnique({ where: { userId: order.userId } });
  if (!subscription || subscription.plan !== order.product || subscription.canceledAt) return;
  await tx.subscription.update({ where: { id: subscription.id }, data: { renewalFailedAt: now } });
  await tx.subscriptionEvent.create({
    data: {
      subscriptionId: subscription.id,
      eventKey: 'failed:' + order.id,
      kind: 'RENEWAL_FAILED',
    },
  });
}

export async function revokePlus(
  tx: Transaction,
  order: { id: string; userId: string },
  now: Date,
) {
  await lockSubscriber(tx, order.userId);
  const grant = await tx.plusGrant.findUnique({ where: { orderId: order.id } });
  if (!grant || grant.revokedAt) return;
  await tx.plusGrant.update({ where: { orderId: grant.orderId }, data: { revokedAt: now } });
  await tx.subscriptionEvent.create({
    data: {
      subscriptionId: grant.subscriptionId,
      eventKey: 'revoked:' + order.id,
      kind: 'REVOKED',
    },
  });
}

export async function changeRenewal(tx: Transaction, userId: string, command: ChangeRenewal) {
  await lockSubscriber(tx, userId);
  const current = await tx.subscription.findUnique({ where: { userId } });
  if (!current) throw Error('NOT_FOUND');
  const kind = command.enabled ? 'RESUMED' : 'CANCELED';
  const eventKey = 'renewal:' + command.requestId;
  const prior = await tx.subscriptionEvent.findUnique({
    where: { subscriptionId_eventKey: { subscriptionId: current.id, eventKey } },
  });
  if (prior) {
    if (prior.kind !== kind) throw Error('IDEMPOTENCY_CONFLICT');
    return;
  }
  await tx.subscriptionEvent.create({ data: { subscriptionId: current.id, eventKey, kind } });
  if (command.enabled === !current.canceledAt) return;
  await tx.subscription.update({
    where: { id: current.id },
    data: { canceledAt: command.enabled ? null : new Date(), renewalFailedAt: null },
  });
}

export async function readPlus(tx: Transaction, userId: string, now = new Date()) {
  const sub = await tx.subscription.findUnique({ where: { userId } });
  if (!sub) {
    return {
      status: 'FREE',
      plan: null,
      renews: false,
      through: null,
      benefits: [],
      appearance: false,
    };
  }
  const [active, latest] = await Promise.all([
    tx.plusGrant.findFirst({
      where: {
        subscriptionId: sub.id,
        startsAt: { lte: now },
        endsAt: { gt: now },
        revokedAt: null,
      },
      orderBy: { endsAt: 'desc' },
    }),
    tx.plusGrant.findFirst({
      where: { subscriptionId: sub.id, startsAt: { lte: now }, revokedAt: null },
      orderBy: { endsAt: 'desc' },
    }),
  ]);
  const expired = latest && latest.endsAt <= now ? latest : null;
  const graceEnd = expired && new Date(expired.endsAt.getTime() + graceDuration);
  const grace =
    !active &&
    expired &&
    !sub.canceledAt &&
    sub.renewalFailedAt &&
    graceEnd &&
    sub.renewalFailedAt.getTime() >= expired.endsAt.getTime() - graceDuration &&
    now < graceEnd;
  return {
    status: active ? 'ACTIVE' : grace ? 'GRACE' : 'EXPIRED',
    plan: sub.plan,
    renews: !sub.canceledAt,
    through: (active?.endsAt ?? (grace ? graceEnd : null))?.toISOString() ?? null,
    benefits: active || grace ? plusBenefits.options : [],
    appearance: !!(active || grace) && sub.appearance,
  };
}

export async function hasPlusBenefit(tx: Transaction, userId: string, benefit: PlusBenefit) {
  if (!featureEnabled('payments')) return false;
  return mayUsePlusBenefit((await readPlus(tx, userId)).benefits, benefit);
}

export async function changePlusAppearance(tx: Transaction, userId: string, enabled: boolean) {
  await lockSubscriber(tx, userId);
  if (enabled && !(await hasPlusBenefit(tx, userId, 'exclusive_profile_themes'))) {
    throw Error('DENIED');
  }
  await tx.subscription.updateMany({ where: { userId }, data: { appearance: enabled } });
}

export async function visiblePlusAppearance(tx: Transaction, userId: string) {
  if (!featureEnabled('payments')) return false;
  return (await readPlus(tx, userId)).appearance;
}

export async function advancedStats(tx: Transaction, userId: string) {
  if (!(await hasPlusBenefit(tx, userId, 'advanced_statistics'))) throw Error('DENIED');
  const { _sum, _max, _count } = await tx.playerRating.aggregate({
    where: { userId },
    _sum: { games: true },
    _max: { rating: true },
    _count: true,
  });
  return {
    ratedMatches: _sum.games ?? 0,
    highestCurrentRating: _max.rating,
    ratingEntries: _count,
  };
}
