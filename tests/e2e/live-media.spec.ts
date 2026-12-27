import { createHash, randomBytes, randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  test,
  chromium,
  expect,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { database } from '../../packages/database/src';
import { pair } from '../../apps/api/src/friendships/friendships.repository';

if (existsSync('.env')) process.loadEnvFile('.env');
const origin = 'http://localhost:3000';
const syntheticMedia = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

async function commit(page: Page, path: string, control: Locator) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/' + path &&
        response.request().method() === 'POST',
      { timeout: 25000 },
    ),
    control.click({ timeout: 20000 }),
  ]);
  expect(response.status(), 'POST /api/v1/' + path).toBe(200);
  return response;
}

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

test.use({
  launchOptions: { args: syntheticMedia },
  actionTimeout: 20000,
  navigationTimeout: 35000,
});

// Observe only synthetic tracks in memory. Never record frames or device identifiers.
async function observeCamera(context: BrowserContext) {
  await context.addInitScript(() => {
    const media = navigator.mediaDevices;
    const capture = media.getUserMedia.bind(media);
    const tracks: MediaStreamTrack[] = [];
    let attempts = 0;
    let denied = 0;
    let failure = 'none';
    media.getUserMedia = async (constraints) => {
      if (constraints?.video) attempts++;
      const stream = await capture(constraints).catch((error: unknown) => {
        if (constraints?.video) {
          failure = error instanceof DOMException &&
            ['NotFoundError', 'NotAllowedError', 'NotReadableError', 'OverconstrainedError'].includes(error.name)
            ? error.name : 'other';
        }
        if (constraints?.video && failure === 'NotAllowedError') {
          denied++;
        }
        throw error;
      });
      tracks.push(...stream.getVideoTracks());
      return stream;
    };
    Object.assign(window, {
      cameraProbe: () => ({
        attempts,
        denied,
        failure,
        live: tracks.filter((track) => track.readyState === 'live').length,
      }),
    });
  });
}

function cameraState(page: Page) {
  return page.evaluate(() =>
    (window as typeof window & { cameraProbe(): { attempts: number; denied: number; failure: string; live: number } }).cameraProbe(),
  );
}

async function checkCamera(first: Page, second: Page) {
  const camera = first.getByRole('button', { name: /الكاميرا (مقفولة|شغّالة)/ });
  const remoteVideo = second.getByTestId('remote-media-person').locator('video');
  await expect(camera).toHaveAttribute('aria-pressed', 'false');
  await expect(remoteVideo).toHaveCount(0);
  for (const page of [first, second]) {
    expect(await cameraState(page)).toEqual({ attempts: 0, denied: 0, failure: 'none', live: 0 });
  }

  // The context initially grants only microphone permission.
  expect(await first.evaluate(async () => ({
    camera: (await navigator.permissions.query({ name: 'camera' as PermissionName })).state,
    input: (await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === 'videoinput'),
  }))).toEqual({ camera: 'denied', input: true });
  await camera.click();
  await expect(first.locator('.live-media [role="alert"]')).toBeVisible();
  await expect(camera).toHaveAttribute('aria-pressed', 'false');
  expect((await cameraState(first)).live).toBe(0);
  await expect(remoteVideo).toHaveCount(0);

  expect(await cameraState(first)).toMatchObject({
    attempts: 1, denied: 1, failure: 'NotAllowedError', live: 0,
  });
  await first.context().grantPermissions(['microphone', 'camera'], { origin });
  await expect.poll(() => first.evaluate(async () =>
    (await navigator.permissions.query({ name: 'camera' as PermissionName })).state,
  )).toBe('granted');
  const before = await cameraState(first);
  expect(before.attempts).toBeGreaterThan(0);
  expect(before.live).toBe(0);
  await camera.click();
  await expect.poll(() => cameraState(first)).toMatchObject({
    attempts: before.attempts + 1,
    denied: before.denied,
    live: 1,
  });
  await expect(camera).toHaveAttribute('aria-pressed', 'true');
  await expect(remoteVideo).toBeVisible({ timeout: 12000 });
  expect((await cameraState(first)).live).toBe(1);
  expect(await cameraState(second)).toEqual({ attempts: 0, denied: 0, failure: 'none', live: 0 });
  await camera.click();
  await expect(camera).toHaveAttribute('aria-pressed', 'false');
  await expect(remoteVideo).toHaveCount(0);
  await expect.poll(async () => (await cameraState(first)).live).toBe(0);

  // Leave the camera active for the remote hangup check.
  await camera.click();
  await expect(remoteVideo).toBeVisible({ timeout: 12000 });
  expect((await cameraState(first)).live).toBe(1);
}

test('two Arabic mobile sessions connect a call, synchronize mic state and end together', async ({
  browser,
}) => {
  await exerciseCall(browser, false);
});

const syntheticVideo = ['--use-fake-device-for-media-stream'];
test('mobile video capture requires consent and stops on camera off and hangup', async () => {
  // Fake UI auto-grants camera access even when the context grants only audio.
  const browser = await chromium.launch({
    args: syntheticVideo,
    channel: process.platform === 'win32' ? 'msedge' : 'chromium',
  });
  try {
    await exerciseCall(browser, true);
  } finally {
    await browser.close();
  }
});

async function exerciseCall(browser: Browser, video: boolean) {
  test.setTimeout(120000);
  const viewport = { width: 390, height: 844 };
  const remoteBrowser = await chromium.launch({
    args: video ? syntheticVideo : syntheticMedia,
    channel: process.platform === 'win32' ? 'msedge' : video ? 'chromium' : undefined,
  });
  const [a, b] = await Promise.all([
    browser.newContext({ viewport, permissions: ['microphone'] }),
    remoteBrowser.newContext({ viewport, permissions: ['microphone'] }),
  ]);
  const users = fixtures();
  try {
    if (video) await Promise.all([observeCamera(a), observeCamera(b)]);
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
      second.goto(origin + '/calls/' + randomUUIDv7()),
    ]);
    await expect(first.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(second.getByRole('link', { name: 'سجل المكالمات' })).toBeVisible({
      timeout: 15000,
    });
    const start = await commit(first, 'calls', first.getByRole('button', { name: video ? 'مكالمة فيديو' : 'مكالمة صوتية' }));
    const { id } = (await start.json()).data as { id: string };
    await expect(first).toHaveURL(origin + '/calls/' + id, { timeout: 15000 });
    await expect(first.getByTestId('call-status')).toHaveAttribute('data-state', 'RINGING');
    await expect(first.getByTestId('live-media-state')).toHaveCount(0);
    await second.getByRole('link', { name: /مكالمة واردة/ }).click();
    await expect(second.getByTestId('live-media-state')).toHaveCount(0);
    await commit(
      second,
      'calls/' + id + '/actions',
      second.getByRole('button', { name: 'قبول المكالمة' }),
    );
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
    if (video) await checkCamera(first, second);
    await first.getByTestId('media-microphone').click();
    await expect(second.getByTestId('remote-mic-status')).toHaveAttribute('data-mic', 'on', {
      timeout: 12000,
    });
    await first.getByTestId('media-microphone').click();
    await expect(second.getByTestId('remote-mic-status')).toHaveAttribute('data-mic', 'off');
    await commit(
      second,
      'calls/' + id + '/actions',
      second.getByRole('button', { name: 'إنهاء المكالمة' }),
    );
    await Promise.all(
      [first, second].map(async (page) => {
        await expect(page.getByTestId('call-status')).toHaveAttribute('data-state', 'ENDED');
        await expect(page.getByTestId('live-media-state')).toHaveCount(0);
      }),
    );
    if (video) {
      await expect.poll(async () => (await cameraState(first)).live).toBe(0);
      expect(await cameraState(second)).toEqual({ attempts: 0, denied: 0, failure: 'none', live: 0 });
    }
  } finally {
    try {
      await Promise.all([a.close(), remoteBrowser.close()]);
    } finally {
      await users.close();
    }
  }
}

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
    const creation = await commit(
      host,
      'social-rooms',
      host.getByRole('button', { name: 'اعمل لمة' }),
    );
    const { id } = (await creation.json()).data as { id: string };
    await expect(host).toHaveURL(origin + '/rooms/' + id, { timeout: 20000 });
    await commit(
      host,
      'social-rooms/' + id + '/join',
      host.getByRole('button', { name: 'انضم للّمة' }),
    );
    await expect(host.getByTestId('live-media-state')).toHaveAttribute('data-state', 'connected', {
      timeout: 25000,
    });
    await guest.goto(origin + '/home');
    await guest.getByRole('link', { name: 'لمة تجريبية' }).click();
    await commit(
      guest,
      'social-rooms/' + id + '/join',
      guest.getByRole('button', { name: 'انضم للّمة' }),
    );
    await expect(guest.getByTestId('live-media-state')).toHaveAttribute('data-state', 'connected', {
      timeout: 25000,
    });
    await expect(guest.getByTestId('media-microphone')).toHaveCount(0);
    await guest.getByRole('textbox', { name: 'رسالة للّمة' }).fill('رسالة صوت اللمة');
    await guest.getByRole('button', { name: 'إرسال' }).click();
    await expect(host.getByText('رسالة صوت اللمة', { exact: true })).toBeVisible();
    await commit(
      host,
      'social-rooms/' + id + '/actions',
      host.getByRole('button', { name: 'انهِ اللمة' }),
    );
    await expect(guest.getByText('اللمة خلصت', { exact: true })).toBeVisible();
  } finally {
    try {
      await Promise.all([a.close(), b.close()]);
    } finally {
      await users.close();
    }
  }
});
