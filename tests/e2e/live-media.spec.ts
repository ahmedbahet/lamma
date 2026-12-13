import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { test, chromium, expect, type BrowserContext } from '@playwright/test';
import { database } from '../../packages/database/src';
import { pair } from '../../apps/api/src/friendships/friendships.repository';

if (existsSync('.env')) process.loadEnvFile('.env');
const origin = 'http://localhost:3000';
const syntheticMedia = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

function fixtures() {
  const db = database();
  const ids: string[] = [];
  return {
    db,
    async account(context: BrowserContext, displayName: string) {
      const username = 'live' + randomBytes(7).toString('hex');
      const token = randomBytes(32).toString('base64url');
      const hash = createHash('sha256').update(token).digest('hex');
      const user = await db.user.create({
        data: {
          state: 'ACTIVE',
          profile: {
            create: {
              username,
              normalizedUsername: username,
              displayName,
              privateName: 'Synthetic',
              birthDate: new Date('2000-01-01'),
            },
          },
          sessions: {
            create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
          },
        },
      });
      ids.push(user.id);
      await context.addCookies([{ name: 'lamma', value: token, url: origin, httpOnly: true }]);
      return user.id;
    },
    async close() {
      if (!ids.length) return db.$disconnect();
      const userId = { in: ids };
      try {
        await db.$transaction(async (tx) => {
          for (const id of [...ids].sort())
            await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
          const calls = await tx.call.findMany({
            where: { initiatorId: userId },
            select: { id: true },
          });
          const rooms = await tx.socialRoom.findMany({
            where: { createdById: userId },
            select: { id: true },
          });
          await tx.outboxEvent.deleteMany({
            where: {
              aggregateId: {
                in: [...ids, ...calls.map(({ id }) => id), ...rooms.map(({ id }) => id)],
              },
            },
          });
          await tx.socialRoom.deleteMany({ where: { createdById: userId } });
          await tx.conversation.deleteMany({ where: { creatorId: userId } });
          await tx.securityEvent.deleteMany({ where: { userId } });
          await tx.session.deleteMany({ where: { userId } });
          await tx.userProfile.deleteMany({ where: { userId } });
          await tx.user.deleteMany({ where: { id: userId } });
        });
      } finally {
        await db.$disconnect();
      }
    },
  };
}

test.use({ launchOptions: { args: syntheticMedia } });

test('two Arabic mobile sessions connect a call, synchronize mic state and end together', async ({
  browser,
}) => {
  test.setTimeout(120000);
  const viewport = { width: 390, height: 844 };
  const remoteBrowser = await chromium.launch({
    args: syntheticMedia,
    channel: process.platform === 'win32' ? 'msedge' : undefined,
  });
  const [a, b] = await Promise.all([
    browser.newContext({ viewport, permissions: ['microphone'] }),
    remoteBrowser.newContext({ viewport, permissions: ['microphone'] }),
  ]);
  const users = fixtures();
  try {
    const [caller, callee] = await Promise.all([
      users.account(a, 'المتصل التجريبي'),
      users.account(b, 'المستقبل التجريبي'),
    ]);
    const conversation = await users.db.conversation.create({
      data: {
        kind: 'DIRECT',
        creatorId: caller,
        ...pair(caller, callee),
        members: { create: [{ userId: caller }, { userId: callee }] },
      },
    });
    const [first, second] = await Promise.all([a.newPage(), b.newPage()]);
    await Promise.all([
      first.goto(origin + '/chats/' + conversation.id),
      second.goto(origin + '/calls/history'),
    ]);
    await expect(first.locator('html')).toHaveAttribute('dir', 'rtl');
    await first.getByRole('button', { name: 'مكالمة صوتية' }).click();
    await expect(first).toHaveURL(/\/calls\/[\w-]+$/);
    await expect(first.getByTestId('call-status')).toHaveAttribute('data-state', 'RINGING');
    await expect(first.getByTestId('live-media-state')).toHaveCount(0);
    await second.getByRole('link', { name: /مكالمة واردة/ }).click();
    await expect(second.getByTestId('live-media-state')).toHaveCount(0);
    await second.getByRole('button', { name: 'قبول المكالمة' }).click();
    await Promise.all(
      [first, second].map((page) =>
        expect(page.getByTestId('live-media-state')).toHaveAttribute('data-state', 'connected', {
          timeout: 25000,
        }),
      ),
    );
    await expect(first.getByTestId('local-mic-status')).toHaveAttribute('data-mic', 'off');
    await expect(second.getByTestId('local-mic-status')).toHaveAttribute('data-mic', 'off');
    await expect(second.getByTestId('remote-mic-status')).toHaveAttribute('data-mic', 'off');
    await first.getByTestId('media-microphone').click();
    await expect(second.getByTestId('remote-mic-status')).toHaveAttribute('data-mic', 'on', {
      timeout: 12000,
    });
    await first.getByTestId('media-microphone').click();
    await expect(second.getByTestId('remote-mic-status')).toHaveAttribute('data-mic', 'off');
    await second.getByRole('button', { name: 'إنهاء المكالمة' }).click();
    await Promise.all(
      [first, second].map(async (page) => {
        await expect(page.getByTestId('call-status')).toHaveAttribute('data-state', 'ENDED');
        await expect(page.getByTestId('live-media-state')).toHaveCount(0);
      }),
    );
  } finally {
    try {
      await Promise.all([a.close(), remoteBrowser.close()]);
    } finally {
      await users.close();
    }
  }
});

test('an Arabic mobile room opens from Home, receives a socket message and ends', async ({
  browser,
}) => {
  test.setTimeout(120000);
  const viewport = { width: 390, height: 844 };
  const [a, b] = await Promise.all([
    browser.newContext({ viewport }),
    browser.newContext({ viewport }),
  ]);
  const users = fixtures();
  try {
    await Promise.all([users.account(a, 'مضيف تجريبي'), users.account(b, 'ضيف تجريبي')]);
    const [host, guest] = await Promise.all([a.newPage(), b.newPage()]);
    await host.goto(origin + '/rooms/create');
    await host.getByRole('textbox', { name: 'اسم اللمة' }).fill('لمة تجريبية');
    await host.getByRole('button', { name: 'اعمل لمة' }).click();
    await expect(host).toHaveURL(/\/rooms\/[\w-]+$/);
    await host.getByRole('button', { name: 'انضم للّمة' }).click();
    await expect(host.getByTestId('live-media-state')).toHaveAttribute('data-state', 'connected', {
      timeout: 25000,
    });
    await guest.goto(origin + '/home');
    await guest.getByRole('link', { name: 'لمة تجريبية' }).click();
    await guest.getByRole('button', { name: 'انضم للّمة' }).click();
    await expect(guest.getByTestId('live-media-state')).toHaveAttribute('data-state', 'connected', {
      timeout: 25000,
    });
    await expect(guest.getByTestId('media-microphone')).toHaveCount(0);
    await guest.getByRole('textbox', { name: 'رسالة للّمة' }).fill('رسالة صوت اللمة');
    await guest.getByRole('button', { name: 'إرسال' }).click();
    await expect(host.getByText('رسالة صوت اللمة', { exact: true })).toBeVisible();
    await host.getByRole('button', { name: 'انهِ اللمة' }).click();
    await expect(guest.getByText('اللمة خلصت', { exact: true })).toBeVisible();
  } finally {
    try {
      await Promise.all([a.close(), b.close()]);
    } finally {
      await users.close();
    }
  }
});
