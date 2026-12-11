import { randomUUIDv7 } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { Transaction, database } from '@lamma/database';
import {
  initialize,
  tick,
  submit,
  transition,
  type Frame,
  type GameConfig,
  type Intent,
} from '@lamma/game-engine';
import { resolveGame, type Module } from '@lamma/game-modules';
type DB = ReturnType<typeof database>;
type State = Frame<unknown>;
export type Match = Awaited<ReturnType<DB['gameMatch']['findUniqueOrThrow']>>;
const json = (value: unknown) => JSON.parse(JSON.stringify(value));
export async function loadGame(tx: Transaction, roomId: string) {
  const room = await tx.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
  const config = await tx.gameConfig.findUniqueOrThrow({ where: { id: room.configId } });
  const version = await tx.gameVersion.findUniqueOrThrow({ where: { id: config.versionId } });
  const definition = await tx.gameDefinition.findUniqueOrThrow({
    where: { id: version.definitionId },
  });
  return {
    game: resolveGame(definition.slug, version.version),
    config: config.settings as GameConfig,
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
        const { game, config } = await loadGame(tx, match.roomId);
        if (match.phase === 'CREATED') {
          const players = await tx.gameRoomMember.findMany({
            where: { roomId: match.roomId, leftAt: null },
            select: { id: true },
            orderBy: { id: 'asc' },
          });
          const frame = initialize(game, config, players, match.seed, this.clock);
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
  async advance(id: string, intent?: Intent<unknown>) {
    const owner = this.owners.get(id);
    if (!owner) throw Error('NOT_OWNER');
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM game_matches WHERE id=${id}::uuid FOR UPDATE`;
      const match = await tx.gameMatch.findUniqueOrThrow({ where: { id } });
      if (owner.fence !== match.fence || (await this.redis.get(lock(id))) !== owner.token)
        throw Error('LEASE_LOST');
      const { game } = await loadGame(tx, match.roomId);
      const frame = await recover(tx, match, game);
      const now = this.clock();
      const seen = new Set<string>();
      if (intent && (await tx.gameAction.findUnique({ where: { id: intent.actionId } })))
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
      return next;
    });
  }
  async scan() {
    const matches = await this.db.gameMatch.findMany({
      where: {
        phase: { in: ['CREATED', 'COUNTDOWN', 'ROUND_ACTIVE', 'ROUND_RESOLVING', 'ROUND_RESULTS'] },
      },
      select: { id: true, deadline: true },
    });
    const active = new Set(matches.map((m) => m.id));
    for (const id of this.owners.keys()) if (!active.has(id)) await this.drop(id);
    for (const { id, deadline } of matches) {
      try {
        if ((await this.acquire(id)) && deadline && deadline.getTime() <= this.clock())
          await this.advance(id);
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
