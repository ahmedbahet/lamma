import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { database } from '../../packages/database/src';
import { datingCopy, datingLabels } from '../../packages/localization/src/dating';
import { load } from '../../packages/localization/src';

if (existsSync('.env')) process.loadEnvFile('.env');
const origin = 'http://127.0.0.1:3000';
const c = datingCopy['ar-EG'];
const labels = datingLabels['ar-EG'];
const mobile = { baseURL: origin, viewport: { width: 390, height: 844 } };
const click = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click({ timeout: 20000 });

test.use({ actionTimeout: 20000, navigationTimeout: 35000 });

function fixtures() {
  const db = database();
  const ids: string[] = [];
  return {
    async account(
      context: BrowserContext,
      displayName: string,
      gender: 'woman' | 'man',
      region: string,
      enrolled = true,
    ) {
      const username = 'date' + randomBytes(8).toString('hex');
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
            create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
          },
          ...(enrolled
            ? {
                ageAssurance: { create: { provider: 'mock', passedAt: new Date() } },
                datingEnrollment: { create: { optedInAt: new Date(), safetyVersion: 1 } },
                datingProfile: {
                  create: {
                    gender,
                    region,
                    language: 'ar-EG',
                    preferences: {
                      create: {
                        minAge: 18,
                        maxAge: 50,
                        genders: [gender === 'woman' ? 'man' : 'woman'],
                        regions: [region],
                        discoverable: true,
                      },
                    },
                  },
                },
              }
            : {}),
        },
      });
      ids.push(id);
      await context.addCookies([{ name: 'lamma', value: token, url: origin, httpOnly: true }]);
    },
    async close() {
      try {
        const userId = { in: ids };
        await db.$transaction(async (tx) => {
          await tx.blindDateSession.deleteMany({ where: { participants: { some: { userId } } } });
          await tx.socialRoom.deleteMany({ where: { createdById: userId } });
          await tx.conversation.deleteMany({ where: { creatorId: userId } });
          await tx.outboxEvent.deleteMany({ where: { aggregateId: userId } });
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

async function slowMobile(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 200,
    downloadThroughput: 96_000,
    uploadThroughput: 48_000,
    connectionType: 'cellular3g',
  });
  return session;
}

test('Arabic mobile onboarding, preferences, mutual likes and private chat', async ({
  browser,
}) => {
  test.setTimeout(155000);
  const f = fixtures();
  const contexts = await Promise.all([browser.newContext(mobile), browser.newContext(mobile)]);
  const [left, right] = contexts;
  const partner = 'نور التجريبية';
  try {
    await f.account(left, 'هدى التجريبية', 'woman', 'fayoum', false);
    await f.account(right, partner, 'man', 'fayoum');
    const a = await left.newPage();
    const b = await right.newPage();
    await a.goto('/dating/discover');
    await expect(a.getByRole('main').getByRole('alert')).toHaveText(load('ar-EG').t('denied'));
    await a.getByRole('link', { name: c.onboarding, exact: true }).click();
    await expect(a.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(a.getByRole('button', { name: c.assure, exact: true })).toBeDisabled();
    await a.getByRole('checkbox', { name: c.mock, exact: true }).check();
    await click(a, c.assure);
    await expect(a.getByRole('status').filter({ hasText: c.assured })).toBeVisible();
    await expect(a.getByRole('button', { name: c.join, exact: true })).toBeDisabled();
    await a.getByRole('checkbox', { name: c.agree, exact: true }).check();
    await click(a, c.join);
    await expect(a.getByRole('button', { name: c.withdraw, exact: true })).toBeVisible();

    await a.goto('/dating/profile');
    await a.getByLabel(c.bio).fill('ملف تجريبي للتعارف');
    await a.getByRole('combobox', { name: c.gender, exact: true }).selectOption('woman');
    await a.getByRole('combobox', { name: c.region, exact: true }).selectOption('fayoum');
    await click(a, c.save);
    await expect(a.getByRole('status').filter({ hasText: c.saved })).toBeVisible();
    await a.goto('/dating/preferences');
    await a.getByRole('checkbox', { name: labels.gender.man, exact: true }).check();
    await a.getByRole('listbox', { name: new RegExp(c.regions) }).selectOption('fayoum');
    await a.getByRole('checkbox', { name: c.discoverable, exact: true }).check();
    await click(a, c.save);
    await expect(a.getByRole('status').filter({ hasText: c.saved })).toBeVisible();

    await a.goto('/dating/discover');
    await expect(a.getByRole('heading', { name: new RegExp(partner) })).toBeVisible();
    await click(a, c.addCrush);
    await expect(a.getByRole('status').filter({ hasText: c.saved })).toBeVisible();
    await a.goto('/dating/crushes');
    await expect(a.getByText(partner, { exact: true })).toHaveCount(0);
    await click(a, c.clearSlot);
    await expect(a.getByRole('button', { name: c.clearSlot, exact: true })).toHaveCount(0);
    await a.goto('/dating/discover');
    await click(a, c.like);
    await expect(a.getByText(c.empty, { exact: true })).toBeVisible();
    await b.goto('/dating/likes');
    await expect(b.getByText(c.mutualLikes)).toBeVisible();
    await b.goto('/dating/discover');
    await click(b, c.like);
    await expect(b.getByText(c.empty, { exact: true })).toBeVisible();
    await Promise.all([a.goto('/dating/matches'), b.goto('/dating/matches')]);
    await Promise.all([
      a.getByRole('link', { name: c.chat, exact: true }).click(),
      b.getByRole('link', { name: c.chat, exact: true }).click(),
    ]);
    const connection = await slowMobile(a);
    await click(a, c.chatConsent);
    await expect(a.getByText(c.chatWait)).toBeVisible();
    await click(b, c.chatConsent);
    const message = 'رسالة تعارف تجريبية';
    await a.getByLabel(c.message, { exact: true }).fill(message);
    await click(a, c.send);
    await expect(b.getByText(message, { exact: true })).toBeVisible({ timeout: 15000 });
    await connection.detach();
    await click(a, load('ar-EG').t('switchLanguage'));
    await expect(a.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(a.getByRole('heading', { name: datingCopy.en.chat, exact: true })).toBeVisible();
    await left.setOffline(true);
    await expect(a.getByRole('status').filter({ hasText: load('en').t('offline') })).toBeVisible();
    await left.setOffline(false);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    await f.close();
  }
});

test('Arabic mobile blind date waits for both final choices before revealing profiles', async ({
  browser,
}) => {
  test.setTimeout(135000);
  const f = fixtures();
  const contexts = await Promise.all([browser.newContext(mobile), browser.newContext(mobile)]);
  const [left, right] = contexts;
  const partner = 'كريم التجريبي';
  try {
    await f.account(left, 'ملك التجريبية', 'woman', 'ismailia');
    await f.account(right, partner, 'man', 'ismailia');
    const a = await left.newPage();
    const b = await right.newPage();
    await Promise.all([a.goto('/dating/blind-date'), b.goto('/dating/blind-date')]);
    const connection = await slowMobile(a);
    await click(a, c.queue);
    await expect(a.getByText(c.waiting)).toBeVisible();
    await click(b, c.queue);
    await Promise.all([click(a, labels.choices.consentYes), click(b, labels.choices.consentYes)]);
    for (let turn = 1; turn <= 3; turn++) {
      const round = c.round + ' ' + new Intl.NumberFormat('ar-EG').format(turn);
      await Promise.all([
        expect(a.getByRole('heading', { name: round })).toBeVisible(),
        expect(b.getByRole('heading', { name: round })).toBeVisible(),
      ]);
      await Promise.all([click(a, labels.choices.skip), click(b, labels.choices.skip)]);
    }
    await click(a, labels.choices.shareYes);
    await expect(a.getByText(partner, { exact: true })).toHaveCount(0);
    await expect(b.getByText('ملك التجريبية', { exact: true })).toHaveCount(0);
    await click(b, labels.choices.shareYes);
    await expect(a.getByText(c.matchResult)).toBeVisible();
    await expect(a.getByText(partner, { exact: true })).toBeVisible();
    await connection.detach();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    await f.close();
  }
});
