import type { Transaction } from '@lamma/database';
import { events } from '@lamma/event-contracts';
import type { ObjectiveClaim } from '@lamma/validation';
import { gameplayRules, grantReward, lockEconomy, rewardDay } from './rewards.repository';

type Definition = Awaited<ReturnType<Transaction['mission']['findMany']>>[number];
type Kind = 'DAILY' | 'ACHIEVEMENT';

function claimRule(kind: string) {
  return kind === 'DAILY' ? 'DAILY_MISSION' : 'ACHIEVEMENT';
}

function currentPeriod(kind: string, at: Date) {
  return kind === 'DAILY' ? rewardDay(at).toISOString().slice(0, 10) : 'lifetime';
}

async function describe(tx: Transaction, userId: string, mission: Definition, period: string) {
  const [progress, completed, rule] = await Promise.all([
    tx.rewardClaim.count({
      where: {
        userId,
        ruleCode: mission.ruleCode ?? { in: gameplayRules },
        activityDay: period === 'lifetime' ? undefined : new Date(period + 'T00:00:00.000Z'),
      },
    }),
    tx.userMission.findUnique({
      where: { userId_missionId_period: { userId, missionId: mission.id, period } },
    }),
    tx.rewardRule.findUniqueOrThrow({ where: { code: claimRule(mission.kind) } }),
  ]);
  const award = completed
    ? await tx.rewardClaim.findUnique({
        where: { userId_sourceId: { userId, sourceId: completed.id } },
      })
    : null;
  return {
    id: mission.id,
    code: mission.code,
    period,
    goal: mission.goal,
    progress: completed ? mission.goal : Math.min(progress, mission.goal),
    claimed: !!completed,
    xp: award?.xp ?? rule.xp,
    coins: award?.coins ?? rule.coins,
  };
}

export async function readObjectives(tx: Transaction, userId: string, kind: Kind, at = new Date()) {
  const definitions = await tx.mission.findMany({
    where: { kind, enabled: true },
    orderBy: { id: 'asc' },
  });
  const period = currentPeriod(kind, at);
  return {
    items: await Promise.all(definitions.map((mission) => describe(tx, userId, mission, period))),
  };
}

export async function claimObjective(
  tx: Transaction,
  userId: string,
  input: ObjectiveClaim,
  at = new Date(),
) {
  await lockEconomy(tx, userId);
  const mission = await tx.mission.findUnique({ where: { id: input.objectiveId } });
  if (!mission) throw Error('NOT_FOUND');
  const view = await describe(tx, userId, mission, input.period);
  if (view.claimed) return view;
  if (
    !mission.enabled ||
    input.period !== currentPeriod(mission.kind, at) ||
    view.progress < mission.goal
  )
    throw Error('CONFLICT');
  const completed = await tx.userMission.create({
    data: { userId, missionId: mission.id, period: input.period, completedAt: at },
  });
  const source = await tx.outboxEvent.create({
    data: {
      eventType: events.objectiveClaimed,
      aggregateId: userId,
      correlationId: completed.id,
      schemaVersion: 1,
      payload: {},
    },
  });
  const award = await grantReward(tx, userId, {
    sourceId: completed.id,
    sourceEventId: source.id,
    occurredAt: at,
    ruleCode: claimRule(mission.kind),
  });
  if (!award) throw Error('CONFLICT');
  return { ...view, claimed: true, xp: award.xp, coins: award.coins };
}
