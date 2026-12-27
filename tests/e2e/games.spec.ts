import { test, expect, type Page } from '@playwright/test';
import { randomUUIDv7, randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');
const origin = 'http://127.0.0.1:3000';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
async function signIn(db: ReturnType<typeof database>, p: Page) {
  const token = randomBytes(32).toString('base64url'),
    hash = createHash('sha256').update(token).digest('hex');
  const user = await db.user.create({
    data: {
      state: 'ACTIVE',
      sessions: {
        create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
      },
    },
  });
  await p.context().addCookies([{ name: 'lamma', value: token, url: origin, httpOnly: true }]);
  return user.id;
}

// Delivery is per socket. The next player must render the accepted version before
// submitting another intent. Keep the original five-second acknowledgement budget.
async function expectSaved(sender: Page, next: Page) {
  const deadline = Date.now() + 5000;
  const remaining = () => Math.max(1, deadline - Date.now());
  await expect(sender.getByText('إجابتك اتسجلت')).toBeVisible();
  const version = await sender.getByTestId('match').getAttribute('data-version', {
    timeout: remaining(),
  });
  expect(version).toMatch(/^\d+$/);
  await expect(next.getByTestId('match')).toHaveAttribute('data-version', version!, {
    timeout: remaining(),
  });
}

async function socialMatch(
  pages: Page[],
  slug: string,
  play: () => Promise<void>,
  configure?: () => Promise<void>,
  timerMs?: number,
  resultsTimeout = 35000,
) {
  const db = database();
  const [host, ...guests] = pages;
  const ids = await Promise.all(pages.map((p) => signIn(db, p)));
  let roomId: string | undefined;
  try {
    await host!.goto('/games/' + slug, { timeout: 90000 });
    await host!.locator('a[href^="/games/create"]').click();
    await configure?.();
    await button(host!, 'اعمل أوضة').click();
    const invite = host!.getByLabel('كود الدعوة');
    await expect(invite).toBeVisible({ timeout: 30000 });
    const roomUrl = host!.url();
    roomId = roomUrl.split('/').pop()!;
    if (timerMs) {
      const room = await db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      const config = await db.gameConfig.findUniqueOrThrow({ where: { id: room.configId } });
      await db.gameConfig.update({
        where: { id: room.configId },
        data: { settings: { ...(config.settings as object), timerMs } },
      });
      await host!.reload();
    }
    const endpoint = origin + '/api/v1/rooms/' + roomId;
    const post = async (p: Page, data: object) => {
      const bootstrap = await p.request.get(origin + '/api/v1/auth/bootstrap');
      expect(bootstrap.ok(), 'room bootstrap returned ' + bootstrap.status()).toBe(true);
      const { csrf } = (await bootstrap.json()).data;
      return p.request.post(endpoint, {
        headers: { origin, 'x-csrf-token': csrf },
        data,
      });
    };
    let code = await invite.inputValue();
    const members = [host!];
    for (const guest of guests) {
      let joined = await post(guest, { op: 'join', code });
      if (joined.status() === 404) {
        // A lobby socket reconnect can transfer the host and revoke the original invite.
        for (const member of members) {
          const renewed = await post(member, { op: 'invite' });
          if (!renewed.ok()) continue;
          code = (await renewed.json()).data.code;
          joined = await post(guest, { op: 'join', code });
          break;
        }
      }
      expect(joined.ok(), 'room join returned ' + joined.status()).toBe(true);
      members.push(guest);
    }
    await Promise.all(guests.map((guest) => guest.goto(roomUrl)));
    for (const p of pages) {
      const channel = await p.context().newCDPSession(p);
      await channel.send('Network.enable');
      await channel.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 100,
        downloadThroughput: 600000,
        uploadThroughput: 80000,
      });
      await button(p, 'جاهز').click();
    }
    await Promise.any(pages.map((p) => button(p, 'ابدأ اللعب').click({ timeout: 15000 })));
    await play();
    await expect(host!.getByRole('heading', { name: 'النتيجة' })).toBeVisible({
      timeout: resultsTimeout,
    });
  } finally {
    await Promise.all(guests.map((p) => p.close()));
    if (roomId) {
      const room = await db.gameRoom.findUnique({ where: { id: roomId } });
      await db.gameMatch.deleteMany({ where: { roomId } });
      await db.gameRoom.deleteMany({ where: { id: roomId } });
      if (room) await db.gameConfig.deleteMany({ where: { id: room.configId } });
    }
    await db.session.deleteMany({ where: { userId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
}

test('Arabic mobile match bluff-master', async ({ browser, page }) => {
  test.setTimeout(180000);
  const peers = await Promise.all(
    [0, 1].map(() => browser.newPage({ viewport: { width: 390, height: 844 } })),
  );
  const pages = [page, ...peers];
  await socialMatch(
    pages,
    'bluff-master',
    async () => {
      for (const round of [1, 2]) {
        await expect(page.getByTestId('match')).toHaveAttribute('data-round', String(round), {
          timeout: 12000,
        });
        for (const [i, p] of pages.entries()) {
          const input = p.getByLabel('إجابتك');
          await expect(input).toBeEnabled({ timeout: 12000 });
          await input.fill('الإجابة ' + i);
          await button(p, 'جاوب').click();
          if (i < pages.length - 1) await expectSaved(p, pages[i + 1]!);
        }
        for (const [i, p] of pages.entries()) {
          await expect(button(p, 'الإجابة ' + i)).toBeDisabled({ timeout: 15000 });
          await p.locator('.choices button:enabled').first().click({ timeout: 12000 });
          if (i < pages.length - 1) await expectSaved(p, pages[i + 1]!);
        }
        await expect(page.getByText('الإجابة الصح ·', { exact: false })).toBeVisible({
          timeout: 15000,
        });
      }
    },
    undefined,
    30000,
    45000,
  );
});
test('Arabic mobile match truth-or-dare', async ({ browser, page }) => {
  test.setTimeout(180000);
  const peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await socialMatch(
    [page, peer],
    'truth-or-dare',
    async () => {
      for (const round of [1, 2]) {
        await expect(page.getByTestId('match')).toHaveAttribute('data-round', String(round), {
          timeout: 12000,
        });
        await button(page, round === 1 ? 'صراحة' : 'تحدّي').click({ timeout: 12000 });
        await expect(button(page, 'خلصت')).toBeEnabled();
        await expect(button(peer, 'خلصت')).toHaveCount(0);
        await button(page, 'خلصت').click();
        await expect(page.getByText('إجابتك اتسجلت')).toBeVisible();
        await button(peer, 'عدّي').click({ timeout: 12000 });
      }
    },
    async () => {
      await page.getByLabel('التصنيف').selectOption('creative');
    },
  );
});

test('Arabic mobile match would-you-rather', async ({ browser, page }) => {
  test.setTimeout(180000);
  const peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await socialMatch([page, peer], 'would-you-rather', async () => {
    for (const round of [1, 2]) {
      await expect(page.getByTestId('match')).toHaveAttribute('data-round', String(round), {
        timeout: 12000,
      });
      await page.locator('.choices button').first().click({ timeout: 12000 });
      await expect(page.getByText('إجابتك اتسجلت')).toBeVisible();
      await expect(peer.getByText('الأصوات', { exact: false })).toHaveCount(0);
      await peer.locator('.choices button').last().click({ timeout: 12000 });
      await expect(page.getByText('الأصوات 1', { exact: false })).toHaveCount(2);
    }
  });
  await expect(page.getByText('الأصوات 1', { exact: true })).toHaveCount(4);
});

test('Arabic mobile match most-likely-to', async ({ browser, page }) => {
  test.setTimeout(180000);
  const peers = await Promise.all(
    [0, 1].map(() => browser.newPage({ viewport: { width: 390, height: 844 } })),
  );
  const pages = [page, ...peers];
  await socialMatch(pages, 'most-likely-to', async () => {
    const seat = await page.getByTestId('match').getAttribute('data-me');
    await button(page, 'شيل اسمي من الاختيارات').click({ timeout: 12000 });
    await expectSaved(page, peers[0]!);
    for (const [i, p] of peers.entries()) {
      await button(p, 'موافق اسمي يظهر').click({ timeout: 12000 });
      if (i === 0) await expectSaved(p, peers[1]!);
    }
    for (const round of [1, 2]) {
      await expect(page.getByTestId('match')).toHaveAttribute('data-round', String(round), {
        timeout: 12000,
      });
      for (const [i, p] of pages.entries()) {
        await expect(p.locator('[data-seat]')).toHaveCount(2, { timeout: 12000 });
        await expect(p.locator('[data-seat="' + seat + '"]')).toHaveCount(0);
        await p.locator('[data-seat]').first().click({ timeout: 12000 });
        if (i < pages.length - 1) await expectSaved(p, pages[i + 1]!);
      }
      await expect(page.getByText('الأصوات 3', { exact: false })).toBeVisible();
    }
  });
  await expect(page.getByText('الأصوات 3', { exact: true })).toHaveCount(2);
});

test('Arabic mobile match compatibility', async ({ browser, page }) => {
  test.setTimeout(180000);
  const peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await socialMatch([page, peer], 'compatibility', async () => {
    await button(page, 'موافق ألعب').click({ timeout: 12000 });
    await expect(page.getByText('إجابتك اتسجلت')).toBeVisible();
    await expect(button(page, 'مش عايز ألعب')).toBeVisible();
    await expect(page.locator('.choices [data-poll-choice]')).toHaveCount(0);
    await button(peer, 'موافق ألعب').click();
    await page.locator('[data-poll-choice="b"]').click({ timeout: 12000 });
    await expect(page.getByText('إجابتك اتسجلت')).toBeVisible();
    await expect(peer.getByText('ملخص اختياراتكم')).toHaveCount(0);
    await peer.locator('[data-poll-choice="b"]').click();
    await expect(page.getByTestId('match')).toHaveAttribute('data-round', '2', { timeout: 12000 });
    await button(page, 'عدّي').click({ timeout: 12000 });
    await expect(page.getByText('إجابتك اتسجلت')).toBeVisible();
    await peer.locator('[data-poll-choice="b"]').click();
    await expect(page.getByText('اختيارات متشابهة 1')).toBeVisible();
    await expect(page.getByText('أسئلة اتعدّت 1')).toBeVisible();
    await button(page, 'موافق على نسخ الملخص').click();
    await expect(button(page, 'انسخ الملخص')).toHaveCount(0);
    await expect(page.getByText('إجابتك اتسجلت')).toBeVisible();
    await button(peer, 'موافق على نسخ الملخص').click();
  });
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
  await button(page, 'انسخ الملخص').click();
  await expect(page.getByText('اتنسخ')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('اختيارات متشابهة 1');
  expect(text).not.toContain('حكاية');
});

for (const [slug, count] of [
  ['egyptian-trivia', 10],
  ['who-knows-me', 2],
  ['egyptian-movies', 2],
  ['football-quiz', 2],
  ['guess-emoji', 2],
  ['finish-the-phrase', 2],
  ['riddles', 2],
] as const)
  test('Arabic mobile match ' + slug, async ({ browser, page }) => {
    test.setTimeout(240000);
    const db = database(),
      peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const ids = await Promise.all([page, peer].map((p) => signIn(db, p)));
    let roomId = '';
    let disconnect: (() => Promise<void>) | undefined;
    await page.routeWebSocket(/\/socket\.io\//, (ws) => {
      const server = ws.connectToServer();
      disconnect = async () => {
        await server.close();
        await ws.close();
      };
    });
    try {
      await page.goto('/games/' + slug, { timeout: 90000 });
      await page.locator('a[href^="/games/create"]').click();
      if (slug === 'egyptian-movies') await page.getByLabel('التصنيف').selectOption('actors');
      await button(page, 'اعمل أوضة').click();
      const input = page.getByLabel('كود الدعوة');
      await expect(input).toBeVisible({ timeout: 30000 });
      roomId = page.url().split('/').pop()!;
      const code = await input.inputValue();
      const csrf = (await (await peer.request.get(origin + '/api/v1/auth/bootstrap')).json()).data
        .csrf;
      const joined = await peer.request.post(origin + '/api/v1/rooms/' + roomId, {
        headers: { origin, 'x-csrf-token': csrf },
        data: { op: 'join', code },
      });
      expect(joined.ok()).toBeTruthy();
      await peer.goto(page.url());
      for (const p of [page, peer]) {
        const channel = await p.context().newCDPSession(p);
        await channel.send('Network.enable');
        await channel.send('Network.emulateNetworkConditions', {
          offline: false,
          latency: 100,
          downloadThroughput: 600000,
          uploadThroughput: 80000,
        });
        await button(p, 'جاهز').click();
      }
      // A reconnect in the lobby may transfer host privileges to the other seat.
      await Promise.any([page, peer].map((p) => button(p, 'ابدأ اللعب').click({ timeout: 15000 })));
      for (let round = 1; round <= count; round++) {
        const match = page.getByTestId('match');
        await expect(match).toHaveAttribute('data-round', String(round), { timeout: 30000 });
        const textGame = ['guess-emoji', 'finish-the-phrase', 'riddles'].includes(slug);
        const option = (p: Page) =>
          textGame ? p.getByLabel('إجابتك') : p.locator('.choices button').first();
        await expect(option(page)).toBeEnabled({ timeout: 12000 });
        if (round === 2) {
          const seat = await match.getAttribute('data-me'),
            deadline = await match.getAttribute('data-deadline'),
            score = await match.getAttribute('data-score');
          await disconnect!();
          await expect(page.getByTestId('match')).toHaveCount(0);

          await expect(match).toHaveAttribute('data-me', seat!, { timeout: 10000 });
          await expect(match).toHaveAttribute('data-score', score!);
          await expect(match).toHaveAttribute('data-deadline', deadline!);
        }
        if (slug === 'riddles' && round === 1) {
          await button(page, 'تلميح (يخصم ٥٠ نقطة)').click();
          await expect(button(page, 'تلميح (يخصم ٥٠ نقطة)')).toHaveCount(0);
        }
        if (textGame) {
          await option(page).fill('1');
          await button(page, 'جاوب').click();
        } else await option(page).click();
        await expect(page.getByText('إجابتك اتسجلت')).toBeVisible({ timeout: 5000 });
        if (textGame) {
          await option(peer).fill('1');
          await button(peer, 'جاوب').click();
        } else await option(peer).click({ timeout: 10000 });
      }
      await expect(page.getByRole('heading', { name: 'النتيجة' })).toBeVisible({ timeout: 35000 });
      if (slug === 'who-knows-me') {
        await button(page, 'تحدّي لَمّة').click();
        const link = await page.getByLabel('افتح الدعوة').inputValue();
        expect(new URL(link).origin).toBe(origin);
        const og = await page.request.get(link);
        expect(await og.text()).toContain('property="og:image"');
        const card = await page.request.get(origin + '/game-card/ar-EG.png');
        expect(card.headers()['content-type']).toContain('image/png');
        await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
        await button(page, 'انسخ الرابط').click();
        await expect(page.getByText('اتنسخ')).toBeVisible();
        await button(page, 'العب تاني').click();
        await expect(page.getByLabel('كود الدعوة')).toBeVisible({ timeout: 15000 });
        expect(page.url().endsWith(roomId)).toBe(false);
      }
      await page.goto('/games/history');
      await expect(page.locator('a[href^="/results/"]')).toHaveCount(1);
    } finally {
      await peer.close();
      if (roomId) {
        const room = await db.gameRoom.findUnique({ where: { id: roomId } });
        const replays = await db.gameRoom.findMany({
          where: { creatorId: { in: ids }, sourceMatchId: { not: null } },
        });
        await db.gameRoom.deleteMany({ where: { id: { in: replays.map((r) => r.id) } } });
        await db.gameConfig.deleteMany({ where: { id: { in: replays.map((r) => r.configId) } } });
        await db.gameMatch.deleteMany({ where: { roomId } });
        await db.gameRoom.deleteMany({ where: { id: roomId } });
        if (room) await db.gameConfig.deleteMany({ where: { id: room.configId } });
      }
      await db.session.deleteMany({ where: { userId: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: ids } } });
      await db.$disconnect();
    }
  });
test('guest warm-up on a throttled phone', async ({ page, browser }) => {
  test.setTimeout(180000);
  const db = database(),
    host = await browser.newPage(),
    userId = await signIn(db, host);
  let roomId = '';
  try {
    const csrf = (await (await host.request.get(origin + '/api/v1/auth/bootstrap')).json()).data
      .csrf;
    const room = (
      await (
        await host.request.post(origin + '/api/v1/rooms', {
          headers: { origin, 'x-csrf-token': csrf },
          data: {
            requestId: randomUUIDv7(),
            slug: 'egyptian-trivia',
            version: '1',
            kind: 'PRIVATE_CASUAL',
            settings: {
              limit: 4,
              rounds: 10,
              timerMs: 15000,
              categories: [],
              difficulty: 'easy',
              spectators: false,
              chat: false,
            },
          },
        })
      ).json()
    ).data;
    roomId = room.roomId;
    const channel = await page.context().newCDPSession(page);
    await channel.send('Network.enable');
    await channel.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 300,
      downloadThroughput: 90000,
      uploadThroughput: 40000,
    });
    await channel.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const start = Date.now();
    await page.goto('/join/' + room.code);
    await page.getByLabel('اسمك في اللعبة').fill('نور 7amada');
    await button(page, 'ادخل الأوضة').click();
    await button(page, '٦').click();
    await expect(page.getByRole('status')).toContainText('إجابتك اتسجلت');
    const elapsed = Date.now() - start;
    console.log('Warm-up ms', elapsed);
    expect(elapsed).toBeLessThan(30000);
    expect(
      await db.gameRoomMember.count({
        where: { roomId, nickname: 'نور 7amada', warmupAnswer: 'c' },
      }),
    ).toBe(1);
    // End the slow-phone measurement before loading the full development app bundle.
    await channel.detach();
    await page.getByRole('link', { name: 'ادخل الأوضة' }).click();
    await expect(page.getByText('نور 7amada')).toBeVisible({ timeout: 40000 });
  } finally {
    await host.close();
    const room = roomId ? await db.gameRoom.findUnique({ where: { id: roomId } }) : null;
    if (room) {
      const guest = await db.gameRoomMember.findFirst({
        where: { roomId, guestId: { not: null } },
      });
      await db.gameRoom.delete({ where: { id: roomId } });
      await db.gameConfig.delete({ where: { id: room.configId } });
      if (guest?.guestId) {
        await db.gameGuest.delete({ where: { id: guest.guestId } });
        await db.session.delete({ where: { id: guest.guestId } });
      }
    }
    await db.session.deleteMany({ where: { userId } });
    await db.user.delete({ where: { id: userId } });
    await db.$disconnect();
  }
});

for (const slug of [
  'xo',
  'four-in-a-row',
  'memory-match',
  'word-challenge',
  'quick-reflex',
] as const) {
  test(`Arabic mobile match ${slug}`, async ({ browser, page }) => {
    test.setTimeout(180000);
    const peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await socialMatch(
      [page, peer],
      slug,
      async () => {
        if (slug === 'xo') {
          for (const [player, cell] of [
            [page, 1],
            [peer, 4],
            [page, 2],
            [peer, 5],
            [page, 3],
          ] as const)
            await button(player, `خانة ${cell}`).click({ timeout: 12000 });
        } else if (slug === 'four-in-a-row') {
          for (const [player, column] of [
            [page, 1],
            [peer, 2],
            [page, 1],
            [peer, 2],
            [page, 1],
            [peer, 2],
            [page, 1],
          ] as const)
            await button(player, `عمود ${column}`).click({ timeout: 12000 });
        } else if (slug === 'memory-match') {
          await button(page, 'كارت 1').click({ timeout: 12000 });
          await button(page, 'كارت 2').click({ timeout: 12000 });
          await button(page, 'كمّل').click({ timeout: 12000 });
        } else if (slug === 'word-challenge') {
          await page.getByLabel('إجابتك').fill('كتاب');
          await button(page, 'جاوب').click({ timeout: 12000 });
          await expect(page.getByText('كتاب', { exact: true })).toBeVisible();
        } else {
          await expect(peer.getByRole('button', { name: /اضغط بسرعة/ })).toBeEnabled({
            timeout: 12000,
          });
          const version = await peer.getByTestId('match').getAttribute('data-version');
          await page.getByRole('button', { name: /اضغط بسرعة/ }).click({ timeout: 12000 });
          await expect(peer.getByTestId('match')).not.toHaveAttribute('data-version', version!);
          await peer.getByRole('button', { name: /اضغط بسرعة/ }).click({ timeout: 12000 });
        }
      },
      undefined,
      12000,
    );
  });
}

test('Arabic mobile match secret impostor', async ({ browser, page }) => {
  test.setTimeout(180000);
  const peers = await Promise.all(
    Array.from({ length: 3 }, () => browser.newPage({ viewport: { width: 390, height: 844 } })),
  );
  const players = [page, ...peers];
  await socialMatch(
    players,
    'secret-impostor',
    async () => {
      await expect(page.getByRole('heading', { name: 'اكتب تلميح' })).toBeVisible();
      const roles = await Promise.all(
        players.map((p) =>
          p.getByRole('heading', { name: /إنت المندس|إنت من الفريق/ }).textContent(),
        ),
      );
      expect(roles.filter((role) => role === 'إنت المندس')).toHaveLength(1);
      const spy = players[roles.indexOf('إنت المندس')]!;
      await expect(spy.getByText('حاجات في البيت', { exact: true })).toBeVisible();
      await page.getByLabel('اكتب تلميح').fill('مفيد');
      await button(page, 'اكتب تلميح').click();
      await expect(page.getByText('مفيد', { exact: true })).toBeVisible({ timeout: 12000 });
      await expect(page.getByRole('heading', { name: 'صوّت على المندس' })).toBeVisible({
        timeout: 12000,
      });
      await page.getByRole('button', { name: /لاعب/ }).first().click();
    },
    undefined,
    7000,
  );
});

test('Arabic mobile Draw & Guess with ten players', async ({ browser, page }) => {
  test.setTimeout(240000);
  const peers = await Promise.all(
    Array.from({ length: 9 }, () => browser.newPage({ viewport: { width: 390, height: 844 } })),
  );
  const players = [page, ...peers];
  await socialMatch(
    players,
    'draw-and-guess',
    async () => {
      const words = /^(مروحة|مفتاح|ساعة|كرسي|لمبة|مراية)$/;
      await Promise.all(
        players.map((p) => expect(p.getByRole('img', { name: 'لوحة الرسم' })).toBeVisible()),
      );
      const views = await Promise.all(
        players.map((p) => p.getByRole('heading', { name: words }).count()),
      );
      expect(views.reduce((sum, count) => sum + count, 0)).toBe(1);
      const artist = players[views.indexOf(1)]!;
      const viewer = players.find((p) => p !== artist)!;
      const word = await artist.getByRole('heading', { name: words }).textContent();
      await expect(artist.getByRole('timer')).toBeVisible();
      const canvas = artist.getByRole('img', { name: 'لوحة الرسم' });
      const rect = (await canvas.boundingBox())!;
      const viewerMatch = viewer.getByTestId('match');
      const channel = await viewer.context().newCDPSession(viewer);
      await channel.send('Network.enable');
      await channel.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 280,
        downloadThroughput: 90000,
        uploadThroughput: 40000,
      });
      try {
        for (const offset of [20, 38, 56, 74]) {
          const version = await viewerMatch.getAttribute('data-version');
          await artist.mouse.move(rect.x + offset, rect.y + 20);
          await artist.mouse.down();
          await artist.mouse.move(rect.x + offset + 18, rect.y + 80, { steps: 12 });
          await artist.mouse.up();
          await expect(viewerMatch).not.toHaveAttribute('data-version', version!, {
            timeout: 2000,
          });
        }
      } finally {
        await channel.detach();
      }
      await expect(button(viewer, 'بلّغ عن الرسمة')).toBeEnabled({ timeout: 5000 });
      await expect
        .poll(() =>
          viewer.getByRole('img', { name: 'لوحة الرسم' }).evaluate((node) =>
            (node as HTMLCanvasElement)
              .getContext('2d')!
              .getImageData(0, 0, 1000, 1000)
              .data.some((value) => value > 0),
          ),
        )
        .toBe(true);
      await button(viewer, 'بلّغ عن الرسمة').click();
      await expect(viewer.getByText('البلاغ اتسجل')).toBeVisible({ timeout: 6500 });
      await viewer.getByLabel('خمّن الرسمة').fill(word!);
      await button(viewer, 'خمّن الرسمة').click();
      await expect(viewer.getByText('تخمين صحيح')).toBeVisible();
    },
    undefined,
    20000,
    55000,
  );
});

test('Arabic mobile Egyptian Challenge transitions between playlist games', async ({
  browser,
  page,
}) => {
  test.setTimeout(180000);
  const peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await socialMatch(
    [page, peer],
    'egyptian-challenge',
    async () => {
      const match = page.getByTestId('match');
      await expect(match.getByText('خمّن الإيموجي', { exact: true })).toBeVisible();
      await page.getByLabel('إجابتك').fill('تجربة');
      await button(page, 'جاوب').click();
      await button(page, 'تلميح (يخصم ٥٠ نقطة)').click({ timeout: 18000 });
      await expect(match).toHaveAttribute('data-round', '2');
    },
    async () => {
      await page.getByLabel('عدد الأدوار').selectOption('2');
      await page.getByLabel('الصعوبة').selectOption('hard');
    },
    9000,
  );
});

test('Arabic mobile Game Center validates an invitation code and opens the invite', async ({
  page,
  browser,
}) => {
  const host = await browser.newPage();
  const db = database();
  const owner = await signIn(db, host);
  let roomId = '';
  try {
    const csrf = (await (await host.request.get(origin + '/api/v1/auth/bootstrap')).json()).data
      .csrf;
    const result = await host.request.post(origin + '/api/v1/rooms', {
      headers: { origin, 'x-csrf-token': csrf },
      data: {
        requestId: randomUUIDv7(),
        slug: 'xo',
        version: '1',
        kind: 'PRIVATE_CASUAL',
        settings: {
          rounds: 1,
          timerMs: 12000,
          limit: 2,
          categories: [],
          difficulty: 'easy',
          spectators: false,
          chat: false,
        },
      },
    });
    expect(result.ok()).toBe(true);
    const room = (await result.json()).data;
    roomId = room.roomId;
    await page.goto('/games');
    const form = page.locator('form').filter({ has: page.getByLabel('كود الدعوة') });
    await form.getByLabel('كود الدعوة').fill('wrong');
    await form.getByRole('button').click();
    await expect(form.getByRole('alert')).toBeVisible();
    await form.getByLabel('كود الدعوة').fill(room.code);
    await form.getByRole('button').click();
    await expect(page.getByLabel('اسمك في اللعبة')).toBeVisible({ timeout: 30000 });
  } finally {
    await host.close();
    if (roomId) {
      const room = await db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      await db.gameRoom.delete({ where: { id: roomId } });
      await db.gameConfig.delete({ where: { id: room.configId } });
    }
    await db.session.deleteMany({ where: { userId: owner } });
    await db.user.delete({ where: { id: owner } });
    await db.$disconnect();
  }
});
