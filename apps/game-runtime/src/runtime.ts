import { channel } from 'node:diagnostics_channel';
import { randomUUIDv7 } from 'node:crypto';
import { track } from '@lamma/analytics';
import { events, gameMetrics } from '@lamma/event-contracts';
import type { Redis } from 'ioredis';
import { questionContent, type Transaction, type database } from '@lamma/database';
import {
  initialize,
  tick,
  submit,
  transition,
  type Frame,
  type GameConfig,
  type Intent,
} from '@lamma/game-engine';
import { resolveGame, gameWithQuestions, needsQuestions, type Module } from '@lamma/game-modules';
import { recordDrawingReport, recordVisibleSubmissionReport } from './report';
type DB = ReturnType<typeof database>;
type State = Frame<unknown>;
export type Match = Awaited<ReturnType<DB['gameMatch']['findUniqueOrThrow']>>;
const json = (value: unknown) => JSON.parse(JSON.stringify(value));
export async function loadGame(tx: Transaction, roomId: string) {
  const [definition] = await tx.$queryRaw<{
    id: string; slug: string; version: string; settings: GameConfig;
  }[]>`
    SELECT d.id, d.slug, v.version, c.settings
    FROM game_rooms r
    JOIN game_configs c ON c.id = r.config_id
    JOIN game_versions v ON v.id = c.version_id
    JOIN game_definitions d ON d.id = v.definition_id
    WHERE r.id = ${roomId}::uuid`;
  if (!definition) throw Error('NOT_FOUND');
  return {
    game: resolveGame(definition.slug, definition.version),
    config: definition.settings,
    slug: definition.slug,
    definitionId: definition.id,
  };
}
export async function recover(tx: Transaction, match: Match, game: Module) {
  const matchId = match.id;
  const saved = await tx.gameSnapshot.findFirstOrThrow({
    where: { matchId, stateVersion: { lte: match.stateVersion } },
    orderBy: { stateVersion: 'desc' },
  });
  let frame = saved.frame as unknown as State;
  const actions = await tx.gameAction.findMany({
    where: { matchId, stateVersion: { gt: saved.stateVersion, lte: match.stateVersion } },
    orderBy: { stateVersion: 'asc' },
  });
  for (const row of actions) {
    const clock = () => row.occurredAt.getTime();
    frame = row.playerId
      ? submit(
          game,
          frame,
          {
            actionId: row.id,
            playerId: row.playerId,
            action: row.payload,
            stateVersion: frame.stateVersion,
          },
          new Set(),
          clock,
        )
      : tick(game, frame, clock);
    if (frame.stateVersion !== row.stateVersion) throw Error('LOG_GAP');
  }
  if (frame.stateVersion !== match.stateVersion || frame.phase !== match.phase)
    throw Error('CORRUPT_FRAME');
  return frame;
}
const refresh =
  "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('pexpire',KEYS[1],ARGV[2]) end return 0";
const release =
  "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0";
const lock = (id: string) => 'game:lease:' + id;
import { mayUseFeature, ownsResource } from '@lamma/permissions';
import { matchResults, gameCommand } from '@lamma/validation';
import { gameEvents, commandChannel } from '@lamma/event-contracts';
export async function seat(tx: Transaction, roomId: string, sessionId: string) {
  const session = await tx.session.findFirst({
    where: { id: sessionId, revokedAt: null, expiresAt: { gt: new Date() } },
    include: { user: true },
  });
  if (!session) return null;
  const roster = await tx.gameRoomMember.findMany({ where: { roomId, leftAt: null } });
  if (!session.user) {
    const room = await tx.gameRoom.findUnique({ where: { id: roomId } });
    return room?.kind === 'PRIVATE_CASUAL'
      ? roster.find((m) => ownsResource(sessionId, m.guestId))
      : null;
  }
  const id = session.user.id;
  if (!mayUseFeature(session.user, 'games') || !mayUseFeature(session.user, 'realtime'))
    return null;
  const ids = roster.flatMap((m) => (m.userId ? [m.userId] : []));
  if (
    await tx.userBlock.findFirst({
      where: {
        OR: [
          { ownerId: id, targetId: { in: ids } },
          { targetId: id, ownerId: { in: ids } },
        ],
      },
    })
  )
    return null;
  return roster.find((m) => ownsResource(id, m.userId));
}
export async function playerSnapshot(tx: Transaction, id: string, sessionId: string) {
  const match = await tx.gameMatch.findUniqueOrThrow({ where: { id } });
  const member = await seat(tx, match.roomId, sessionId);
  if (!member) throw Error('DENIED');
  const { game } = await loadGame(tx, match.roomId);
  const frame = await recover(tx, match, game);
  return {
    scope: 'match' as const,
    stateVersion: frame.stateVersion,
    round: frame.round,
    phase: frame.phase,
    deadline:
      game.publicDeadline?.(frame.state, frame.deadline) ??
      (game.publicDeadline ? null : frame.deadline),
    view: game.getPlayerView(frame.state, member.id),
  };
}
export function commands(runtime: Runtime) {
  const sub = runtime.redis.duplicate();
  const ready = sub.subscribe(commandChannel);
  sub.on('message', (_, message) => {
    void (async () => {
      const { event, sessionId } = gameCommand.parse(JSON.parse(message));
      const id = event.aggregateId;
      if (!runtime.owners.has(id)) return;
      await runtime.advance(
        id,
        { ...event.payload, playerId: '', actionId: event.eventId },
        sessionId,
      );
    })().catch(() => {
      /* Unaccepted intents never advance the match. */
    });
  });
  return { ready, close: () => sub.disconnect() };
}
export class Runtime {
  readonly owners = new Map<string, { token: string; fence: number }>();
  constructor(
    readonly db: DB,
    readonly redis: Redis,
    readonly clock = Date.now,
    readonly lease = 5000,
  ) {}
  async acquire(id: string) {
    const key = lock(id),
      owner = this.owners.get(id);
    if (owner && (await this.redis.eval(refresh, 1, key, owner.token, this.lease))) return true;
    this.owners.delete(id);
    const token = randomUUIDv7();
    if (!(await this.redis.set(key, token, 'PX', this.lease, 'NX'))) return false;
    try {
      const fence = await this.db.$transaction(async (tx) => {
        const match = await tx.gameMatch.update({
          where: { id },
          data: { fence: { increment: 1 } },
        });
        if ((await this.redis.get(key)) !== token) throw Error('LEASE_LOST');
        const { game, config, slug, definitionId } = await loadGame(tx, match.roomId);
        if (match.phase === 'CREATED') {
          const players = await tx.gameRoomMember.findMany({
            where: { roomId: match.roomId, leftAt: null },
            select: { id: true },
            orderBy: { id: 'asc' },
          });
          let initialGame = game;
          if (needsQuestions(slug))
            initialGame = gameWithQuestions(
              slug,
              await questionContent(tx, definitionId, slug, process.env.NODE_ENV === 'production'),
            );
          const frame = initialize(initialGame, config, players, match.seed, this.clock);
          await tx.gameSnapshot.create({
            data: { matchId: id, stateVersion: 0, frame: json(frame) },
          });
          await tx.gameMatch.update({
            where: { id },
            data: { phase: frame.phase, deadline: new Date(frame.deadline!) },
          });
        } else {
          const frame = await recover(tx, match, game);
          transition(transition(frame, 'RECOVERING'), frame.phase);
        }
        return match.fence;
      });
      this.owners.set(id, { token, fence });
      return true;
    } catch (error) {
      await this.redis.eval(release, 1, key, token);
      throw error;
    }
  }
  async advance(id: string, intent?: Intent<unknown>, sessionId?: string) {
    const owner = this.owners.get(id);
    if (!owner) throw Error('NOT_OWNER');
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM game_matches WHERE id=${id}::uuid FOR UPDATE`;
      const match = await tx.gameMatch.findUniqueOrThrow({ where: { id } });
      if (owner.fence !== match.fence || (await this.redis.get(lock(id))) !== owner.token)
        throw Error('LEASE_LOST');
      const { game } = await loadGame(tx, match.roomId);
      const frame = await recover(tx, match, game);
      let reporterId: string | null = null;
      let guestSeatId: string | null = null;
      if (sessionId && intent) {
        const member = await seat(tx, match.roomId, sessionId);
        if (!member) throw Error('DENIED');
        intent = { ...intent, playerId: member.id };
        if (member.guestId === sessionId) guestSeatId = member.id;
        else reporterId = member.userId;
      }
      const now = this.clock();
      if (intent && intent.action && typeof intent.action === 'object' &&
        'kind' in intent.action && intent.action.kind === 'report_submission') {
        if (!sessionId) throw Error('DENIED');
        await recordVisibleSubmissionReport(tx, { matchId: id, game, frame, intent, reporterId, guestSeatId, now });
        return frame;
      }
      const seen = new Set<string>();
      if (intent && ((await tx.gameAction.findUnique({ where: { id: intent.actionId } })) ||
        (await tx.visibleGameReport.findUnique({ where: { id: intent.actionId } }))))
        seen.add(intent.actionId);
      const next = intent
        ? submit(game, frame, intent, seen, () => now)
        : tick(game, frame, () => now);
      const matchId = id,
        stateVersion = next.stateVersion,
        occurredAt = new Date(now);
      await tx.gameAction.create({
        data: {
          matchId,
          stateVersion,
          occurredAt,
          id: intent?.actionId,
          playerId: intent?.playerId,
          payload: json(intent?.action ?? {}),
        },
      });
      if (intent) await recordDrawingReport(tx, {
        gameId: game.id, action: intent.action, actionId: intent.actionId,
        matchId, round: frame.round, reporterId, guestSeatId, game, frame, playerId: intent.playerId,
      });
      if (next.phase === 'ROUND_ACTIVE' && frame.phase === 'COUNTDOWN')
        await tx.gameRound.create({ data: { matchId, number: next.round, startedAt: occurredAt } });
      if (next.phase === 'ROUND_RESOLVING')
        await tx.gameRound.update({
          where: { matchId_number: { matchId, number: next.round } },
          data: { endedAt: occurredAt },
        });
      if (stateVersion % 5 === 0 || next.deadline === null)
        await tx.gameSnapshot.create({ data: { matchId, stateVersion, frame: json(next) } });
      await tx.gameMatch.update({
        where: { id, fence: owner.fence },
        data: {
          stateVersion,
          phase: next.phase,
          deadline: next.deadline === null ? null : new Date(next.deadline),
        },
      });
      const types: string[] = [gameEvents.updated];
      if (intent) types.push(gameEvents.accepted);
      else if (next.phase === 'ROUND_ACTIVE') types.push(gameEvents.started);
      else if (next.phase === 'ROUND_RESULTS') types.push(gameEvents.ended);

      await tx.outboxEvent.createMany({
        data: types.map((eventType) => ({
          aggregateId: id,
          eventType,
          schemaVersion: 1,
          correlationId: intent?.actionId ?? randomUUIDv7(),
          payload: {
            scope: 'match',
            stateVersion,
            ...(intent ? { actionId: intent.actionId } : {}),
          },
        })),
      });
      return next;
    });
  }
  async persist(id: string) {
    const owner = this.owners.get(id);
    if (!owner) throw Error('NOT_OWNER');
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM game_matches WHERE id=${id}::uuid FOR UPDATE`;
      const match = await tx.gameMatch.findUniqueOrThrow({ where: { id } });
      if (match.phase === 'RESULTS_PERSISTED') return false;
      if (
        match.phase !== 'MATCH_FINISHED' ||
        owner.fence !== match.fence ||
        (await this.redis.get(lock(id))) !== owner.token
      )
        throw Error('NOT_OWNER');
      const { game } = await loadGame(tx, match.roomId);
      const frame = await recover(tx, match, game);
      const result = matchResults.parse(game.getResult(frame.state));
      if (Object.keys(result.scores).some((key) => !frame.players.some((p) => p.id === key)))
        throw Error('INVALID_RESULT');
      const stateVersion = frame.stateVersion + 1;
      const final = { ...frame, ...transition(frame, 'RESULTS_PERSISTED'), stateVersion };
      await tx.gameResult.create({ data: { matchId: id, idempotencyKey: 'match:' + id, result } });
      await tx.gameSnapshot.create({ data: { matchId: id, stateVersion, frame: json(final) } });
      await tx.gameMatch.update({ where: { id }, data: { stateVersion, phase: final.phase } });
      await tx.gameRoom.update({ where: { id: match.roomId }, data: { phase: 'CLOSED' } });
      await track({ name: gameMetrics.completed }, (payload) =>
        tx.outboxEvent.create({
          data: {
            aggregateId: match.roomId,
            correlationId: randomUUIDv7(),
            eventType: events.gameMetric,
            schemaVersion: 1,
            payload,
          },
        }),
      );
      await tx.outboxEvent.create({
        data: {
          aggregateId: id,
          correlationId: randomUUIDv7(),
          eventType: gameEvents.finished,
          schemaVersion: 1,
          payload: { scope: 'match', stateVersion },
        },
      });
      return true;
    });
  }
  async scan() {
    const matches = await this.db.gameMatch.findMany({
      where: {
        phase: {
          in: [
            'CREATED',
            'COUNTDOWN',
            'ROUND_ACTIVE',
            'ROUND_RESOLVING',
            'ROUND_RESULTS',
            'MATCH_FINISHED',
          ],
        },
      },
      select: { id: true, roomId: true, deadline: true, phase: true },
    });
    const gauges = channel('lamma.gauge');
    if (gauges.hasSubscribers) gauges.publish({
      name: 'active_matches',
      value: matches.reduce((n, match) => n + Number(match.phase !== 'MATCH_FINISHED'), 0),
    });
    const active = new Set(matches.map((m) => m.id));
    for (const id of this.owners.keys()) if (!active.has(id)) await this.drop(id);
    for (const { id, roomId, deadline, phase } of matches) {
      try {
        // Skip versions this process cannot serve before competing for their leases.
        if (!this.owners.has(id)) await loadGame(this.db, roomId);
        if (!(await this.acquire(id))) continue;
        if (phase === 'MATCH_FINISHED') await this.persist(id);
        else if (deadline && deadline.getTime() <= this.clock()) {
          try {
            await this.advance(id);
          } catch {
            channel('lamma.business').publish('round_failure');
          }
        }
      } catch {
        /* A bad or unavailable module must not stall other matches. */
      }
    }
  }
  async drop(id: string) {
    const owner = this.owners.get(id);
    this.owners.delete(id);
    if (owner) await this.redis.eval(release, 1, lock(id), owner.token);
  }
  async close() {
    await Promise.all([...this.owners.keys()].map((id) => this.drop(id)));
  }
}
