import type { Transaction } from '@lamma/database';
import {
  events,
  gameEvents,
  gameNotice,
  onboardingCompleted,
  type EventEnvelope,
} from '@lamma/event-contracts';
import { mayUseFeature } from '@lamma/permissions';
import { matchResults } from '@lamma/validation';
import { postWalletMovement } from './wallet.repository';

export const gameplayRules = ['CASUAL_FINISH', 'GAME_WIN', 'RANKED_FINISH'];
const cairoCalendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function rewardDay(at: Date) {
  return new Date(cairoCalendar.format(at) + 'T00:00:00.000Z');
}

export async function lockEconomy(tx: Transaction, userId: string) {
  const key = 'economy:' + userId;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

type RewardSource = {
  sourceId: string;
  sourceEventId: string;
  occurredAt: Date;
  ruleCode: string;
  opponents?: string;
};
type RewardEnvelope = Omit<EventEnvelope, 'payload'> & { payload: unknown };

export async function grantReward(tx: Transaction, userId: string, source: RewardSource) {
  await lockEconomy(tx, userId);
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { state: true, restrictedFeatures: true },
  });
  if (!user || !mayUseFeature(user, 'rewards')) return null;
  const { sourceId, sourceEventId, ruleCode, occurredAt, opponents } = source;
  const prior = await tx.rewardClaim.findUnique({
    where: { userId_sourceId: { userId, sourceId } },
  });
  if (prior) return prior;
  const rule = await tx.rewardRule.findUnique({ where: { code: ruleCode } });
  if (!rule?.enabled) return null;
  const activityDay = rewardDay(occurredAt);
  const scope = { userId, activityDay };
  if ((await tx.rewardClaim.count({ where: { ...scope, ruleCode } })) >= rule.dailyLimit)
    return null;
  if (opponents) {
    const gameplay = { ...scope, ruleCode: { in: gameplayRules } };
    if ((await tx.rewardClaim.count({ where: gameplay })) >= 8) return null;
    if ((await tx.rewardClaim.count({ where: { ...gameplay, opponents } })) >= 2) return null;
  }
  const { xp, coins } = rule;
  const claim = await tx.rewardClaim.create({
    data: { userId, sourceId, sourceEventId, ruleCode, activityDay, opponents, xp, coins },
  });
  if (xp > 0) await tx.xpEvent.create({ data: { userId, sourceId, sourceEventId, amount: xp } });
  if (coins > 0)
    await postWalletMovement(tx, userId, {
      amount: coins,
      currency: 'EARNED_COINS',
      reason: 'REWARD',
      sourceEventId,
      idempotencyKey: claim.id,
    });
  return claim;
}

async function rewardOnboarding(tx: Transaction, raw: RewardEnvelope) {
  const event = onboardingCompleted.safeParse(raw);
  if (!event.success) return;
  const userId = event.data.aggregateId;
  const identity = await tx.authIdentity.findFirst({
    where: { userId, kind: 'email', verifiedAt: { lte: new Date(event.data.occurredAt) } },
    select: { id: true },
  });
  if (identity)
    await grantReward(tx, userId, {
      sourceId: userId,
      sourceEventId: event.data.eventId,
      occurredAt: new Date(event.data.occurredAt),
      ruleCode: 'ONBOARDING',
    });
}

export async function projectVerifiedReward(tx: Transaction, raw: RewardEnvelope) {
  if (raw.eventType === events.onboardingCompleted) return rewardOnboarding(tx, raw);
  const event = gameNotice.safeParse(raw);
  if (
    !event.success ||
    event.data.eventType !== gameEvents.finished ||
    event.data.payload.scope !== 'match'
  )
    return;
  const match = await tx.gameMatch.findUnique({ where: { id: event.data.aggregateId } });
  if (
    match?.phase !== 'RESULTS_PERSISTED' ||
    match.stateVersion !== event.data.payload.stateVersion
  )
    return;
  const result = await tx.gameResult.findUnique({ where: { matchId: match.id } });
  const parsed = matchResults.safeParse(result?.result);
  if (
    !result ||
    !parsed.success ||
    parsed.data.unscored ||
    parsed.data.compatibility ||
    parsed.data.polls
  )
    return;
  const room = await tx.gameRoom.findUnique({
    where: { id: match.roomId },
    include: { battleMatch: true },
  });
  if (!room) return;
  const source = {
    sourceId: result.id,
    sourceEventId: event.data.eventId,
    occurredAt: result.createdAt,
  };
  if (room.kind === 'TOURNAMENT') {
    const assignment = await tx.tournamentMatch.findUnique({
      where: { roomId: room.id },
    });
    if (!assignment || assignment.resultId !== result.id || assignment.outcome !== 'PLAYED') return;
    const tournament = await tx.tournament.findUnique({ where: { id: assignment.tournamentId } });
    if (
      tournament?.status !== 'COMPLETED' ||
      !tournament.championEntryId ||
      assignment.winnerId !== tournament.championEntryId
    )
      return;
    const champion = await tx.tournamentEntry.findUnique({
      where: { id: tournament.championEntryId },
    });
    if (champion) await grantReward(tx, champion.userId, { ...source, ruleCode: 'TOURNAMENT_WIN' });
    return;
  }

  const ranked = room.battleMatch?.mode === 'RANKED';
  if (
    ranked &&
    (await tx.riskSignal.findFirst({ where: { resultId: result.id }, select: { id: true } }))
  )
    return;
  const { scores } = parsed.data;
  const actions = await tx.gameAction.findMany({
    where: {
      matchId: match.id,
      playerId: { in: Object.keys(scores) },
      stateVersion: { lt: match.stateVersion },
    },
    select: { playerId: true },
    distinct: ['playerId'],
  });
  const seats = await tx.gameRoomMember.findMany({
    where: {
      id: { in: actions.flatMap(({ playerId }) => playerId ?? []) },
      roomId: room.id,
      kicked: false,
      guestId: null,
      userId: { not: null },
      joinedAt: { lte: result.createdAt },
    },
    select: { userId: true, id: true },
    orderBy: { userId: 'asc' },
  });
  const candidates = seats.flatMap((seat) =>
    seat.userId ? [{ userId: seat.userId, score: scores[seat.id]! }] : [],
  );
  const users = await tx.user.findMany({
    where: { id: { in: candidates.map(({ userId }) => userId) } },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  const active = new Set(
    users.filter((user) => mayUseFeature(user, 'rewards')).map((user) => user.id),
  );
  const players = candidates.filter(({ userId }) => active.has(userId));
  if (players.length < 2) return;
  const highScore = Math.max(...Object.values(scores));
  const uniqueWinner = Object.values(scores).filter((score) => score === highScore).length === 1;
  const opponents = players.map(({ userId }) => userId).join(',');
  for (const { userId, score } of players) {
    const ruleCode = ranked
      ? 'RANKED_FINISH'
      : uniqueWinner && score === highScore
        ? 'GAME_WIN'
        : 'CASUAL_FINISH';
    await grantReward(tx, userId, { ...source, ruleCode, opponents });
  }
}
