import {protectPhone} from '../../apps/api/src/auth/phone';
import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { database } from '../../packages/database/src';
import { digest } from '../../apps/api/src/auth/challenge.service';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { load, settingsCopy, supportCopy } from '../../packages/localization/src';

if (existsSync('.env')) process.loadEnvFile('.env');
test.use({ baseURL: 'http://localhost:3000' });

async function syntheticAccount(state: 'ACTIVE' | 'SUSPENDED') {
  const url = new URL(process.env.DATABASE_URL!);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || process.env.NODE_ENV === 'production')
    throw Error('Loopback development database required');
  const db = database();
  const username = 'p' + randomBytes(8).toString('hex');
  const password = 'Synthetic ' + randomUUIDv7();
  const hash = await new PasswordService({ contains: async () => false }).hash(password);
  const token = randomBytes(32).toString('base64url');
  const user = await db.user.create({
    data: {
      state,
      profile: { create: {
        username, normalizedUsername: username, displayName: 'حساب تجريبي',
        privateName: 'اسم تجريبي', birthDate: new Date('2000-01-01'),
      } },
      password: { create: { hash } },
      ...(state === 'ACTIVE' && { sessions: { create: {
        tokenHash: digest(token), deviceHash: digest(username), expiresAt: new Date(Date.now() + 600000),
      } } }),
    },
    select: { id: true },
  });
  const userId = user.id;
  return {
    db, userId, password, token,
    async cleanup() {
      await db.passwordCredential.deleteMany({ where: { userId } });
      await db.authIdentity.deleteMany({ where: { userId } });
      await db.securityEvent.deleteMany({ where: { userId } });
      await db.session.deleteMany({ where: { userId } });
      await db.userProfile.deleteMany({ where: { userId } });
      await db.user.deleteMany({ where: { id: userId } });
      await db.$disconnect();
    },
  };
}

test('Arabic privacy settings export a private snapshot and confirm deletion', async ({ page, context }) => {
  test.setTimeout(120000);
  const f = await syntheticAccount('ACTIVE');
  const copy = settingsCopy['ar-EG'];
  const { t } = load('ar-EG');
  try {
    await context.addCookies([{ name: 'lamma', value: f.token, url: 'http://localhost:3000', httpOnly: true }]);
    await page.goto('/settings/privacy-rights');
    const exportRequest = page.getByRole('button', { name: copy.exportRequest });
    const exportForm = page.locator('form').filter({ has: exportRequest });
    await exportForm.getByLabel(t('auth.password')).fill(f.password);
    await exportRequest.click();
    const ready = page.getByRole('button', { name: copy.exportDownload });
    await expect(ready).toBeVisible({ timeout: 30000 });
    const download = page.waitForEvent('download');
    await ready.click();
    expect((await download).suggestedFilename()).toBe('lamma-account.json');
    const remove = page.getByRole('button', { name: copy.deletionRequest });
    const deletionForm = page.locator('form').filter({ has: remove });
    await deletionForm.getByRole('checkbox', { name: copy.deletionConfirm }).check();
    await deletionForm.getByLabel(t('auth.password')).fill(f.password);
    await remove.click();
    await expect(page.getByText(copy.deletionReceived)).toBeVisible({ timeout: 30000 });
    expect(await f.db.accountDeletionRequest.count({ where: { userId: f.userId } })).toBe(1);
    expect(await f.db.dataExportRequest.count({ where: { userId: f.userId } })).toBe(0);
    expect(await f.db.session.count({ where: { userId: f.userId, revokedAt: null } })).toBe(0);
  } finally {
    await f.cleanup();
  }
});

test('Arabic login offers an appeal while a suspended account stays signed out', async ({ page }) => {
  test.setTimeout(120000);
  const f = await syntheticAccount('SUSPENDED');
  const copy = supportCopy['ar-EG'];
  const { t } = load('ar-EG');
  let reportId: string | undefined;
  let reporterId: string | undefined;
  try {
    const reporter = await f.db.user.create({ data: { state: 'ACTIVE' }, select: { id: true } });
    reporterId = reporter.id;
    const phone = '+1999' + String(BigInt('0x' + randomUUIDv7().slice(-12)) % 10000000000n).padStart(10, '0');
    await f.db.authIdentity.create({ data: { userId: f.userId, kind: 'phone', ...protectPhone(phone), verifiedAt: new Date() } });
    const report = await f.db.safetyReport.create({
      data: { reporterId, source: 'profile', sourceKey: randomUUIDv7(), reason: 'harassment' },
    });
    reportId = report.id;
    const moderationCase = await f.db.moderationCase.create({
      data: { reportId, state: 'RESOLVED', priority: 'STANDARD' },
    });
    const resolution = await f.db.moderationAuditLog.create({
      data: { caseId: moderationCase.id, requestId: randomUUIDv7(), operation: 'resolve', request: {} },
    });
    await f.db.moderationDecision.create({
      data: { id: resolution.id, subjectUserId: f.userId, outcome: 'SUSPEND', policyCode: 'SYNTHETIC',
        enforcement: { create: { action: 'SUSPEND' } } },
    });
    await page.goto('/login');
    const panel = page.locator('details').filter({ hasText: copy.suspendedAppeals });
    await panel.locator('summary').click();
    await panel.getByLabel(t('auth.phone')).fill(phone);
    await panel.getByLabel(t('auth.password')).fill(f.password);
    await panel.getByRole('button', { name: copy.findDecisions }).click();
    await panel.getByRole('combobox', { name: copy.appeals }).selectOption(resolution.id);
    await panel.getByLabel(t('auth.password')).fill(f.password);
    await panel.getByLabel(copy.body).fill('طلب مراجعة تجريبي');
    await panel.getByRole('button', { name: copy.appeal, exact: true }).click();
    await expect(panel.getByRole('option', { name: new RegExp(copy.appealed) })).toHaveCount(1);
    expect(await f.db.appeal.count({ where: { decisionId: resolution.id, appellantId: f.userId } })).toBe(1);
    expect(await f.db.session.count({ where: { userId: f.userId, revokedAt: null } })).toBe(0);
  } finally {
    if (reportId) await f.db.safetyReport.deleteMany({ where: { id: reportId } });
    if (reporterId) await f.db.user.deleteMany({ where: { id: reporterId } });
    await f.cleanup();
  }
});
