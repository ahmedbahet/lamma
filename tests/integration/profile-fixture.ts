import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createApi } from '../../apps/api/src/main';
import { database } from '../../packages/database/src';
import { digest } from '../../apps/api/src/auth/challenge.service';
if (existsSync('.env')) process.loadEnvFile('.env');
export async function fixture() {
  const db = database(),
    app = await createApi();
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api/v1/';
  const ids: string[] = [];
  async function account() {
    const token = randomBytes(32).toString('base64url'),
      username = 'p' + randomBytes(8).toString('hex');
    const { id } = await db.user.create({
      data: {
        state: 'ACTIVE',
        profile: {
          create: {
            username,
            normalizedUsername: username,
            displayName: 'اسم',
            privateName: 'secret',
            birthDate: new Date('2000-01-01'),
          },
        },
        sessions: {
          create: {
            tokenHash: digest(token),
            deviceHash: digest(username),
            expiresAt: new Date(Date.now() + 600000),
          },
        },
      },
    });
    ids.push(id);
    const cookie = 'lamma=' + token;
    const csrf = (await (await fetch(base + 'auth/bootstrap', { headers: { cookie } })).json()).data
      .csrf;
    const request = (path: string, method = 'GET', body?: unknown) =>
      fetch(base + path, {
        method,
        headers: {
          cookie,
          origin: 'http://127.0.0.1:3000',
          'x-csrf-token': csrf,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    return { id, username, request, cookie };
  }
  async function close() {
    await app.close();
    const userId = { in: ids };
    await db.userPhoto.deleteMany({ where: { ownerId: userId } });
    await db.mediaAsset.deleteMany({ where: { ownerId: userId } });
    await db.userBlock.deleteMany({ where: { ownerId: userId } });
    await db.securityEvent.deleteMany({ where: { userId } });
    await db.session.deleteMany({ where: { userId } });
    await db.userProfile.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
  async function stopForRestore() {
    await app.close();
    await db.$disconnect();
  }
  return { db, account, close, base, stopForRestore };
}
