import { randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { test as baseTest, expect, type BrowserContext, type Page } from '@playwright/test';
import { database } from '../../packages/database/src';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { storage } from '../../packages/config/src/storage';

if (existsSync('.env')) process.loadEnvFile('.env');
const base = 'http://localhost:3000';
const viewport = { width: 390, height: 844 };

function fixtures() {
  const db = database();
  const ids: string[] = [];
  return {
    db,
    async account(context: BrowserContext, displayName: string) {
      const username = 'chat' + randomBytes(7).toString('hex');
      const token = randomBytes(32).toString('base64url');
      const hash = createHash('sha256').update(token).digest('hex');
      const { id } = await db.user.create({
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
            create: {
              tokenHash: hash,
              deviceHash: hash,
              expiresAt: new Date(Date.now() + 600000),
            },
          },
        },
      });
      ids.push(id);
      await context.addCookies([{ name: 'lamma', value: token, url: base, httpOnly: true }]);
      return { id, username };
    },
    async close() {
      const userId = { in: ids };
      try {
        const voice = await db.mediaAsset.findMany({
          where: { ownerId: userId, voice: true },
          select: { id: true },
        });
        await db.$transaction(async (tx) => {
          for (const id of [...ids].sort()) {
            await tx.$queryRaw`SELECT id FROM users WHERE id=${id}::uuid FOR UPDATE`;
          }
          await tx.outboxEvent.deleteMany({ where: { aggregateId: userId } });
          await tx.conversation.deleteMany({ where: { creatorId: userId } });
          await tx.mediaAsset.deleteMany({ where: { ownerId: userId, voice: true } });
          await tx.securityEvent.deleteMany({ where: { userId } });
          await tx.session.deleteMany({ where: { userId } });
          await tx.userProfile.deleteMany({ where: { userId } });
          await tx.user.deleteMany({ where: { id: userId } });
        });
        for (const { id } of voice) {
          await storage().remove('quarantine/' + id);
          await storage().remove('media/' + id + '/voice.m4a');
        }
      } finally {
        await db.$disconnect();
      }
    },
  };
}

const test = baseTest.extend<{ chatFixtures: ReturnType<typeof fixtures> }>({
  chatFixtures: async ({ page }, use) => {
    const fixture = fixtures();
    try {
      await use(fixture);
    } finally {
      try {
        await page.close();
      } finally {
        await fixture.close();
      }
    }
  },
});

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'الرسالة', exact: true }).fill(text);
  const committed = page.waitForResponse(
    (res) => res.url().endsWith('/messages') && res.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'إرسال', exact: true }).click();
  expect((await committed).status()).toBe(200);
}

test.describe('voice notes on mobile', () => {
  test.use({
    isMobile: async ({ browserName }, use) => {
      // Firefox uses the same touch viewport without mobile emulation.
      await use(browserName !== 'firefox');
    },
    hasTouch: true,
  });

  test('records a synthetic microphone stream, uploads and plays at 1.5×', async ({
    page,
    context,
    browser,
    chatFixtures: f,
  }) => {
    test.skip(process.platform === 'win32', 'Portable FFmpeg and mobile engines run in CI');
    test.setTimeout(100000);
    const peerContext = await browser.newContext();
    const [owner, peer] = await Promise.all([
      f.account(context, 'صاحب التسجيل'),
      f.account(peerContext, 'مستمع تجريبي'),
    ]);
    await peerContext.close();
    await f.db.friendship.create({ data: pair(owner.id, peer.id) });
    await page.goto(base + '/chats/new');
    const opened = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/chats/direct') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'مستمع تجريبي', exact: true }).click();
    const chat = await opened;
    expect(chat.status()).toBe(200);
    await page.waitForURL('**/chats/' + (await chat.json()).data.id, { timeout: 30000 });
    const record = page.getByRole('button', { name: 'سجّل رسالة صوتية' });
    await expect(record).toBeEnabled({ timeout: 30000 });
    // Keep the synthetic device on the chat document. A method installed on a transient
    // MediaDevices wrapper can disappear before the user gesture in WebKit.
    const microphone = await page.evaluateHandle(() => {
      const device = {
        requested: false,
        activated: false,
        resumed: false,
        async getUserMedia(constraints: MediaStreamConstraints) {
          device.requested = constraints.audio === true && !constraints.video;
          device.activated = navigator.userActivation?.isActive ?? false;
          const audio = new AudioContext();
          const destination = audio.createMediaStreamDestination();
          const oscillator = audio.createOscillator();
          oscillator.connect(destination);
          oscillator.start();
          await audio.resume();
          device.resumed = true;
          return destination.stream;
        },
      };
      Object.defineProperty(navigator, 'mediaDevices', { value: device });
      return device;
    });
    await record.tap();
    await expect.poll(() => microphone.evaluate((device) => device.requested)).toBe(true);
    const stop = page.getByRole('button', { name: 'وقّف التسجيل وابعت الرسالة' });
    try {
      await expect(page.locator('[data-voice-state]')).toHaveAttribute('data-voice-state', 'recording', {
        timeout: 15000,
      });
    } catch (error) {
      console.error(
        'Synthetic capture',
        await microphone.evaluate(({ activated, resumed }) => ({ activated, resumed })),
      );
      throw error;
    }
    await page.waitForFunction(() => new Promise<void>((resolve) => setTimeout(resolve, 750)));
    await stop.tap();
    const open = page.getByRole('button', { name: 'افتح الرسالة الصوتية' });
    await expect(open).toBeVisible({ timeout: 75000 });
    const [delivery] = await Promise.all([
      page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname.startsWith('/api/v1/media/content/') &&
          url.searchParams.get('variant') === 'voice'
        );
      }),
      open.tap(),
    ]);
    expect([200, 206]).toContain(delivery.status());
    const audio = page.locator('audio');
    await expect
      .poll(() => audio.evaluate((node: HTMLAudioElement) => node.readyState))
      .toBeGreaterThan(1);
    await page.getByLabel('سرعة التشغيل').selectOption('1.5');
    await audio.evaluate((node: HTMLAudioElement) => node.play());
    await expect
      .poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentTime))
      .toBeGreaterThan(0);
    expect(await audio.evaluate((node: HTMLAudioElement) => node.playbackRate)).toBe(1.5);
  });
});

test('Arabic mobile friends recover an offline conversation in order and lose access on group removal', async ({
  page,
  context,
  browser,
  chatFixtures: f,
}) => {
  test.setTimeout(170000);
  const peerContext = await browser.newContext({ viewport });
  try {
    const [owner, peer] = await Promise.all([
      f.account(context, 'مالك تجريبي'),
      f.account(peerContext, 'صديق المحادثة'),
    ]);
    await f.db.friendship.create({ data: pair(owner.id, peer.id) });
    await page.goto(base + '/chats');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('link', { name: 'شات جديد' }).click();
    await page
      .getByRole('button', { name: 'صديق المحادثة', exact: true })
      .click({ timeout: 35000 });
    await expect(page.getByRole('heading', { name: 'صديق المحادثة' })).toBeVisible({
      timeout: 35000,
    });
    const buddy = await peerContext.newPage();
    await buddy.goto(page.url());
    await expect(buddy.getByRole('heading', { name: 'مالك تجريبي' })).toBeVisible({
      timeout: 35000,
    });
    await send(page, 'رسالة مؤكدة');
    await expect(buddy.getByText('رسالة مؤكدة', { exact: true })).toBeVisible({ timeout: 25000 });

    const network = await peerContext.newCDPSession(buddy);
    await network.send('Network.enable');
    const slowNetwork = {
      offline: false,
      latency: 180,
      downloadThroughput: 22_000,
      uploadThroughput: 12_000,
    };
    await peerContext.setOffline(true);
    await send(page, 'الفاقدة الأولى');
    await send(page, 'الفاقدة الثانية');
    const recovering = buddy.waitForResponse(
      (res) => {
        const url = new URL(res.url());
        return (
          url.pathname.endsWith('/messages') && url.searchParams.get('after') === '1' && res.ok()
        );
      },
      { timeout: 40000 },
    );
    await peerContext.setOffline(false);
    await network.send('Network.emulateNetworkConditions', slowNetwork);
    await recovering;
    await expect(buddy.getByText('الفاقدة الثانية', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    const recovered = buddy.locator('.chat-message p');
    await expect(recovered).toHaveText(['رسالة مؤكدة', 'الفاقدة الأولى', 'الفاقدة الثانية']);
    await network.detach();

    await page.goto(base + '/groups/create');
    await page.getByLabel('اسم المجموعة', { exact: true }).fill('مجموعة تجريبية');
    await page.getByRole('checkbox', { name: 'صديق المحادثة' }).check({ timeout: 30000 });
    await page.getByRole('button', { name: 'إنشاء مجموعة', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'مجموعة تجريبية' })).toBeVisible({
      timeout: 35000,
    });
    await buddy.goto(page.url());
    await expect(buddy.getByRole('heading', { name: 'مجموعة تجريبية' })).toBeVisible({
      timeout: 30000,
    });
    await page.getByText('إعدادات المحادثة', { exact: true }).click();
    await page.getByRole('button', { name: 'إزالة', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'تم الحفظ' })).toBeVisible({
      timeout: 30000,
    });
    await buddy.reload();
    await expect(buddy.getByRole('alert').filter({ hasText: 'المحادثة دي مش متاحة.' })).toBeVisible(
      { timeout: 30000 },
    );
  } finally {
    await peerContext.close();
  }
});

test('Arabic mobile message requests stay separate until the recipient accepts', async ({
  page,
  context,
  browser,
  chatFixtures: f,
}) => {
  test.setTimeout(125000);
  const other = await browser.newContext({ viewport });
  try {
    const [, recipient] = await Promise.all([
      f.account(context, 'مرسل تجريبي'),
      f.account(other, 'مستلم تجريبي'),
    ]);
    await page.goto(base + '/chats/new');
    await page.getByRole('textbox', { name: 'الاسم أو اسم المستخدم' }).fill(recipient.username);
    await page.getByRole('button', { name: 'ابحث عن أشخاص' }).click();
    await page.getByRole('button', { name: 'مستلم تجريبي' }).click({ timeout: 30000 });
    await page.getByLabel('رسالة الطلب', { exact: true }).fill('أهلاً من طلب تجريبي');
    await page.getByRole('button', { name: 'إرسال الطلب', exact: true }).click();
    await expect(page.getByText('مستنيين قبول الطلب', { exact: true })).toBeVisible({
      timeout: 35000,
    });
    const receiver = await other.newPage();
    await receiver.goto(base + '/chats');
    await expect(receiver.getByText('لسه مفيش محادثات هنا.', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await receiver.getByRole('button', { name: 'الطلبات', exact: true }).click();
    await receiver.getByRole('link', { name: /مرسل تجريبي/ }).click({ timeout: 30000 });
    await expect(receiver.getByText('أهلاً من طلب تجريبي', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await receiver.getByRole('button', { name: 'قبول', exact: true }).click();
    await expect(receiver.getByRole('button', { name: 'إرسال', exact: true })).toBeEnabled({
      timeout: 30000,
    });
    await send(receiver, 'أهلاً بعد القبول');
    await expect(page.getByText('أهلاً بعد القبول', { exact: true })).toBeVisible({
      timeout: 30000,
    });
  } finally {
    await other.close();
  }
});
