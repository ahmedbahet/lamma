import { channel } from 'node:diagnostics_channel';
import { dashboard } from './metrics.repository';
import { staffScope, type StaffSection } from '@lamma/permissions';
import type { Transaction } from '@lamma/database';
import type { StaffQuery, StaffRows } from '@lamma/validation';
import type { Actor } from './guard.repository';

// Reuse the overview's existing open-case aggregate. Priority is a six-value database enum.
async function openCases(tx: Transaction) {
  const gauges = channel('lamma.gauge');
  const where = { state: { not: 'RESOLVED' as const } };
  if (!gauges.hasSubscribers) return tx.moderationCase.count({ where });
  const groups = await tx.moderationCase.groupBy({ by: ['priority'], where, _count: { _all: true } });
  for (const priority of ['IMMEDIATE', 'SPECIALIST', 'LIVE', 'STANDARD', 'LOW', 'APPEAL']) {
    gauges.publish({
      name: 'moderation_open_' + priority.toLowerCase(),
      value: groups.find(group => group.priority === priority)?._count._all ?? 0,
    });
  }
  return groups.reduce((sum, group) => sum + group._count._all, 0);
}

export async function sectionRows(
  tx: Transaction,
  actor: Actor,
  section: StaffSection,
  q: StaffQuery,
): Promise<StaffRows> {
  const scope = staffScope(actor.role, section);
  if (!scope) throw Error('DENIED');
  const assigned =
    scope === 'assigned'
      ? (
          await tx.$queryRaw<
            { id: string }[]
          >`SELECT resource_id AS id FROM staff_assignments WHERE staff_id=${actor.id}::uuid AND section=${section}`
        ).map((row) => row.id)
      : undefined;
  const id = { in: assigned, equals: q.id, lt: q.cursor };
  const page = { take: 25, orderBy: { id: 'desc' as const } };
  const summary = scope === 'summary';
  const counts = (values: Record<string, number | string | boolean>) =>
    Object.entries(values).map(([key, value]) => ({ key, value }));
  switch (section) {
    case 'overview':
      return counts({
        registered: await tx.user.count({ where: { state: { not: 'DELETED' } } }),
        active: await tx.user.count({ where: { state: 'ACTIVE' } }),
        sessions: await tx.session.count({
          where: { expiresAt: { gt: new Date() }, revokedAt: null, userId: { not: null } },
        }),
        rooms: await tx.socialRoom.count({ where: { endedAt: null } }),
        playing: await tx.gameMatch.count({ where: { deadline: { gt: new Date() } } }),
        cases: await openCases(tx),
        outbox: await tx.outboxEvent.count({ where: { publishedAt: null } }),
      });
    case 'users': {
      if (summary) return counts({ registered: await tx.user.count() });
      const users = await tx.user.findMany({
        ...page,
        where: {
          id,
          state: { not: 'DELETED' },
          profile: q.search ? { username: { contains: q.search, mode: 'insensitive' } } : undefined,
        },
        select: { id: true, state: true, profile: { select: { username: true } } },
      });
      return users.map((u) => ({
        id: u.id,
        key: 'users',
        value: u.state,
        detail: u.profile?.username,
      }));
    }
    case 'moderation':
    case 'dating': {
      if (summary)
        return counts({ cases: await tx.moderationCase.count(), appeals: await tx.appeal.count() });
      const cases = await tx.moderationCase.findMany({
        ...page,
        where: {
          id,
          report:
            section === 'dating'
              ? { source: { startsWith: 'dating' } }
              : scope === 'game'
                ? { source: { startsWith: 'game' } }
                : { NOT: { source: { startsWith: 'dating' } } },
        },
        select: {
          id: true,
          state: true,
          priority: true,
          createdAt: true,
          report: { select: { source: true } },
        },
      });
      const result: StaffRows = cases.map((c) => ({
        id: c.id,
        key: 'cases',
        value: c.state,
        detail: [c.priority, c.report.source, c.createdAt.toISOString()].join(' · '),
      }));
      if (section === 'dating' && actor.role === 'owner')
        result.push({ key: 'assured', value: await tx.ageAssuranceRecord.count() });
      return result;
    }
    case 'games': {
      const games = await tx.gameDefinition.findMany({ ...page, where: { id } });
      const versions = await tx.gameVersion.findMany({
        where: { definitionId: { in: games.map((g) => g.id) } },
      });
      return games.map((g) => ({
        id: g.id,
        key: 'games',
        value: g.slug,
        detail: versions
          .filter((v) => v.definitionId === g.id)
          .map((v) => v.version)
          .join(', '),
      }));
    }
    case 'questions': {
      const list = await tx.questionBank.findMany({
        ...page,
        where: { id, status: 'pending_review' },
      });
      const translations = await tx.questionTranslation.findMany({
        where: { questionId: { in: list.map((q) => q.id) } },
      });
      return list.map((item) => ({
        id: item.id,
        key: 'questions',
        value: item.category,
        detail: translations
          .filter((t) => t.questionId === item.id)
          .map((t) => t.locale + ' ' + JSON.stringify(t.content))
          .join(' · '),
      }));
    }
    case 'communities':
      return counts({
        communities: await tx.community.count(),
        reports: await tx.communityReport.count(),
        bans: await tx.communityBan.count(),
      });
    case 'rooms':
      return (
        await tx.socialRoom.findMany({
          ...page,
          where: { id, endedAt: null, kind: { not: 'SPEED_DATING' } },
          select: { id: true, kind: true, createdAt: true },
        })
      ).map((r) => ({ id: r.id, key: 'rooms', value: r.kind, detail: r.createdAt.toISOString() }));
    case 'tournaments':
      return [
        ...counts({
          brackets: await tx.tournamentBracket.count(),
          disputes: await tx.competitiveDispute.count({ where: { status: 'OPEN' } }),
        }),
        ...(
          await tx.tournament.findMany({
            ...page,
            where: { id },
            select: { id: true, status: true, title: true },
          })
        ).map((t) => ({ id: t.id, key: 'tournaments', value: t.status, detail: t.title })),
      ];
    case 'economy':
      return [
        ...(await tx.catalogProduct.findMany({ ...page, where: { id } })).map((p) => ({
          id: p.id,
          key: 'catalog',
          value: p.code,
        })),
        ...(await tx.rewardRule.findMany({ take: 50 })).map((r) => ({
          key: 'rules',
          value: r.code,
          detail: r.coins + ' / ' + r.xp,
        })),
        ...counts({ pending: await tx.mockPaymentEvent.count({ where: { reconciledAt: null } }) }),
      ];
    case 'payments':
      if (summary)
        return counts({ payments: await tx.order.count(), refund: await tx.refund.count() });
      return (
        await tx.order.findMany({
          ...page,
          where: { id },
          select: { id: true, status: true, amount: true, currency: true },
        })
      ).map((o) => ({
        id: o.id,
        key: 'payments',
        value: o.status,
        detail: o.amount + ' ' + o.currency,
      }));
    case 'subscriptions':
      if (summary) return counts({ subscriptions: await tx.subscription.count() });
      return (
        await tx.subscription.findMany({
          ...page,
          where: { id },
          select: { id: true, plan: true, canceledAt: true },
        })
      ).map((s) => ({
        id: s.id,
        key: 'subscriptions',
        value: s.plan,
        detail: s.canceledAt?.toISOString(),
      }));
    case 'campaigns':
      return (await tx.featuredContent.findMany({ ...page, where: { id } })).map((b) => ({
        id: b.id,
        key: 'campaigns',
        value: b.active,
        detail: b.slug,
      }));
    case 'support':
      if (summary) return counts({ support: await tx.supportTicket.count() });
      return (
        await tx.supportTicket.findMany({
          ...page,
          where: { id },
          select: { id: true, status: true, category: true },
        })
      ).map((t) => ({ id: t.id, key: 'support', value: t.status, detail: t.category }));
    case 'analytics':
      return dashboard(tx);
    case 'infrastructure':
      return counts({
        outbox: await tx.outboxEvent.count({ where: { publishedAt: null } }),
        pending: await tx.notificationDelivery.count(),
      });
    case 'authentication':
      return counts({
        authentication: process.env.VERIFICATION_PROVIDER ?? 'disabled',
        verified: await tx.verificationChallenge.count({ where: { verifiedAt: { not: null } } }),
        expired: await tx.verificationChallenge.count({
          where: { expiresAt: { lt: new Date() }, verifiedAt: null },
        }),
      });
    case 'configuration':
      return counts({ configuration: process.env.NODE_ENV ?? 'development', schemaVersion: 1 });
    case 'flags':
      return (await tx.featureFlag.findMany({ take: 50 })).map((f) => ({
        key: 'flags',
        value: f.enabled,
        detail: f.key,
      }));
    case 'audit':
      return (
        await tx.auditLog.findMany({ ...page, where: { id, action: { startsWith: 'staff.' } } })
      ).map((a) => ({
        id: a.id,
        key: 'audit',
        value: a.action,
        detail: [a.actorId, a.resourceId, a.occurredAt.toISOString()].join(' · '),
      }));
    case 'staff':
      return (
        await tx.staffAccount.findMany({
          ...page,
          where: { id },
          select: { id: true, role: true, enabled: true },
        })
      ).map((s) => ({ id: s.id, key: 'staff', value: s.enabled, detail: s.role }));
  }
}
