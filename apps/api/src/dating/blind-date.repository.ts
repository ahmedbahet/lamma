import type { Transaction } from '@lamma/database';
import type { BlindDateInput, CompatibilityInput, blindDateGameState } from '@lamma/validation';

const sessionInclude = {
  participants: { select: { userId: true, seat: true, active: true } },
  result: { select: { matched: true, different: true, declined: true } },
} as const;

export function blindSession(db: Transaction, userId: string, id?: string) {
  return db.blindDateSession.findFirst({
    where: { id, participants: { some: { userId } } },
    orderBy: { id: 'desc' },
    include: sessionInclude,
  });
}
export type BlindSession = NonNullable<Awaited<ReturnType<typeof blindSession>>>;
type BlindGame = ReturnType<typeof blindDateGameState.parse>;

export function canQueueBlindDate(db: Transaction, userId: string) {
  return db.datingPreference.findFirst({
    where: {
      userId,
      discoverable: true,
      profile: {
        user: { profile: { OR: [{ privacy: null }, { privacy: { audience: 'PUBLIC' } }] } },
      },
    },
    select: { userId: true },
  });
}

export function waitForBlindDate(db: Transaction, now: Date) {
  return db.blindDateSession.findMany({
    where: {
      stage: 'QUEUED',
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: 'asc' },
    take: 50,
    include: sessionInclude,
  });
}

export function lockBlindQueue(db: Transaction) {
  return db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('dating-blind-queue',0))`;
}

export function lockBlindSession(db: Transaction, id: string) {
  return db.$queryRaw`SELECT id FROM blind_date_sessions WHERE id = ${id}::uuid FOR UPDATE`;
}

export function createBlindSession(db: Transaction, userId: string, expiresAt: Date) {
  return db.blindDateSession.create({
    data: {
      expiresAt,
      participants: { create: { userId, seat: 1 } },
    },
    include: sessionInclude,
  });
}

export function joinBlindSession(
  db: Transaction,
  id: string,
  userId: string,
  game: BlindGame,
  expiresAt: Date,
) {
  return db.blindDateSession.update({
    where: { id },
    data: {
      stage: 'PLAYING',
      game,
      expiresAt,
      participants: { create: { userId, seat: 2 } },
    },
    include: sessionInclude,
  });
}

export function advanceBlindSession(
  db: Transaction,
  id: string,
  game: BlindGame,
  turn: number,
  expiresAt: Date,
) {
  return db.blindDateSession.update({
    where: { id },
    data: { game, turn, expiresAt },
    include: sessionInclude,
  });
}

export async function finishBlindSession(
  db: Transaction,
  id: string,
  stage: 'CLOSED' | 'REVEALED',
  summary?: NonNullable<BlindSession['result']>,
) {
  if (summary)
    await db.compatibilityResult.upsert({
      where: { sessionId: id },
      create: { sessionId: id, ...summary },
      update: summary,
    });
  await db.blindDateParticipant.updateMany({ where: { sessionId: id }, data: { active: false } });
  return db.blindDateSession.update({
    where: { id },
    data: { stage, game: {} },
    include: sessionInclude,
  });
}

export async function recordBlindCommand(
  db: Transaction,
  userId: string,
  input: BlindDateInput,
  fingerprint: string,
) {
  const { sessionId, requestId } = input;
  const where = { sessionId_userId_requestId: { sessionId, userId, requestId } };
  const prior = await db.blindDateCommand.findUnique({ where });
  if (prior) {
    if (prior.fingerprint !== fingerprint) throw Error('IDEMPOTENCY_CONFLICT');
    return false;
  }
  await db.blindDateCommand.create({ data: { sessionId, userId, requestId, fingerprint } });
  return true;
}

export function recordBlindReport(
  db: Transaction,
  sessionId: string,
  userId: string,
  reason: Extract<BlindDateInput, { action: 'REPORT' }>['reason'],
) {
  return db.blindDateReport.createMany({
    data: [{ sessionId, userId, reason }],
    skipDuplicates: true,
  });
}

export async function recordBlindMessage(
  db: Transaction,
  sessionId: string,
  userId: string,
  phrase: Extract<BlindDateInput, { action: 'SAY' }>['phrase'],
) {
  if ((await db.blindDateMessage.count({ where: { sessionId } })) >= 12)
    throw Error('RATE_LIMITED');
  return db.blindDateMessage.create({ data: { sessionId, userId, phrase } });
}

export async function blindMessages(db: Transaction, sessionId: string, actorId: string) {
  const rows = await db.blindDateMessage.findMany({
    where: { sessionId },
    orderBy: { id: 'asc' },
    take: 12,
  });
  return rows.map(({ id, userId, phrase }) => ({ id, mine: userId === actorId, phrase }));
}

export async function questionnaire(db: Transaction, userId: string, input?: CompatibilityInput) {
  if (input) {
    await db.compatibilityAnswer.deleteMany({ where: { userId } });
    await db.compatibilityAnswer.createMany({
      data: input.answers.map(({ question, value }) => ({ userId, questionKey: question, value })),
    });
  }
  const rows = await db.compatibilityQuestion.findMany({
    orderBy: { key: 'asc' },
    include: {
      answers: { where: { userId }, select: { value: true } },
    },
  });
  const latestResult = await db.compatibilityResult.findFirst({
    where: { session: { participants: { some: { userId } } } },
    orderBy: { sessionId: 'desc' },
    select: { matched: true, different: true, declined: true },
  });
  return {
    questions: rows.map(({ key }) => key),
    answers: rows.flatMap(({ key, answers }) =>
      answers.map(({ value }) => ({ question: key, value })),
    ),
    latestResult,
  };
}
