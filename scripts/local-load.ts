import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createApi } from '../apps/api/src/main';
import { digest } from '../apps/api/src/auth/challenge.service';
import { SessionService } from '../apps/api/src/auth/session.service';
import { AuthRepository } from '../apps/api/src/auth/auth.repository';
import { attach } from '../apps/realtime/src/gateway';

const plan = process.argv[2];
if (!['smoke', 'planning'].includes(plan ?? '')) throw Error('Choose smoke or planning');
const dbUrl = new URL(process.env.DATABASE_URL!);
const cache = new URL(process.env.REDIS_URL!);
if (
  process.env.NODE_ENV !== 'development' ||
  process.env.VERIFICATION_PROVIDER !== 'mock' ||
  process.env.PAYMENT_PROVIDER !== 'mock' ||
  process.env.AGE_ASSURANCE_PROVIDER !== 'mock' ||
  dbUrl.hostname !== '127.0.0.1' ||
  dbUrl.pathname !== '/lamma_p21_load' ||
  dbUrl.search ||
  cache.hostname !== '127.0.0.1' ||
  cache.search ||
  cache.protocol !== 'redis:' ||
  process.env.CONTAINER_NETWORK ||
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT ||
  process.env.SENTRY_DSN
)
  throw Error('Requires the isolated loopback load database, cache and mock providers');
const full = plan === 'planning';
const count = full ? 3000 : 40;
const rooms = full ? 225 : 4;
const repo = new AuthRepository();
const db = repo.db;
const sessions = new SessionService(repo);
const tokens = Array.from({ length: count }, () => randomBytes(32).toString('base64url'));
const users = tokens.map(() => randomUUIDv7());
const roomIds = Array.from({ length: rooms }, () => randomUUIDv7());
const chats = Array.from({ length: full ? 100 : 4 }, () => randomUUIDv7());
const api = await createApi();
const server = createServer();
let gateway: ReturnType<typeof attach> | undefined;
try {
  const game = await db.gameDefinition.create({
    data: { slug: 'load-' + randomUUIDv7(), enabled: true },
  });
  const version = await db.gameVersion.create({
    data: {
      definitionId: game.id,
      version: '1',
      minPlayers: 2,
      maxPlayers: 4,
      guestsAllowed: false,
    },
  });
  await db.user.createMany({ data: users.map((id) => ({ id, state: 'ACTIVE' })) });
  await db.session.createMany({
    data: tokens.map((token, i) => ({
      userId: users[i]!,
      deviceHash: digest(users[i]!),
      tokenHash: digest(token),
      expiresAt: new Date(Date.now() + 600000),
    })),
  });
  const configs = roomIds.map(() => randomUUIDv7());
  await db.gameConfig.createMany({
    data: configs.map((id) => ({
      id,
      versionId: version.id,
      settings: {
        limit: 4,
        rounds: 1,
        timerMs: 6000,
        categories: [],
        difficulty: 'easy',
        chat: false,
        spectators: false,
      },
    })),
  });
  await db.gameRoom.createMany({
    data: roomIds.map((id, i) => ({
      id,
      configId: configs[i]!,
      creatorId: users[i * 4]!,
      requestId: randomUUIDv7(),
      kind: 'PRIVATE_CASUAL',
    })),
  });
  await db.gameRoomMember.createMany({
    data: roomIds.flatMap((roomId, i) =>
      users.slice(i * 4, i * 4 + 4).map((userId, j) => ({ roomId, userId, host: j === 0 })),
    ),
  });
  await db.conversation.createMany({
    data: chats.map((id, i) => ({
      id,
      kind: 'GROUP',
      name: 'Synthetic',
      creatorId: users[i * 2]!,
      creationKey: randomUUIDv7(),
    })),
  });
  await db.conversationMember.createMany({
    data: chats.flatMap((conversationId, i) =>
      users.slice(i * 2, i * 2 + 2).map((userId) => ({ conversationId, userId })),
    ),
  });
  await api.listen(0, '127.0.0.1');
  const base = await api.getUrl();
  if (new URL(base).hostname !== '127.0.0.1') throw Error('Loopback only');
  gateway = attach(server, db, cache.toString());

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Missing local server');
  const input = {
    base,
    port: address.port,
    full,
    roomIds,
    chats,
    users: tokens.map((token) => [token, sessions.csrf(token)]),
    ids: Array.from({ length: 1000 }, () => randomUUIDv7()),
  };
  // Supply synthetic sessions only in memory. No fixture files, remote imports or arbitrary hosts.
  const scenario = readFileSync(new URL('../tests/load/local.js', import.meta.url), 'utf8');
  const child = spawn(process.env.K6_PATH ?? 'k6', ['run', '--no-usage-report', '--quiet', '-'], {
    env: {
      NODE_ENV: 'development',
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      NO_PROXY: '127.0.0.1',
    },
    stdio: ['pipe', 'inherit', 'pipe'],
    timeout: 190000,
  });
  child.stderr.resume();
  child.stdin.on('error', () => {});
  child.stdin.end(scenario.replace('/* synthetic */ null', () => JSON.stringify(input)));
  const [code] = await once(child, 'close');
  if (code !== 0) process.exitCode = code ?? 1;
} finally {
  await gateway?.close();
  await api.close();
  await repo.onModuleDestroy();
}
