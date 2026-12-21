import { test, expect } from '@playwright/test';
import { createHmac, randomBytes, randomUUIDv7 } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { database } from '../../packages/database/src';
import { staffSections } from '../../packages/permissions/src';
import { staffLabels, staffText } from '../../packages/localization/src';
import { privateChat } from './private-chat';
process.loadEnvFile('.env');
const apiRequire = createRequire(resolve('apps/api/package.json'));
const { verifyRegistrationResponse } = apiRequire('@simplewebauthn/server');

function currentCode() {
  const key = Buffer.from(process.env.P20_TEST_SEED!, 'base64');
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac('sha1', key).update(step).digest();
  return String((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}

test('a verified owner sees all sections and the case detail without private chat content', async ({
  page,
  baseURL,
}) => {
  const staffId = process.env.P20_TEST_ID!;
  if (
    process.env.NODE_ENV === 'production' ||
    !['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL!).hostname)
  )
    throw Error('Requires a local test database');
  const db = database();
  const reportId = randomUUIDv7(),
    caseId = randomUUIDv7();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto('/');
  const challenge = randomBytes(32);
  const registration = await page.evaluate(
    async ({ staffId, bytes }) => {
      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: new Uint8Array(bytes),
          rp: { name: 'Lamma', id: 'localhost' },
          user: { id: new TextEncoder().encode(staffId), name: staffId, displayName: staffId },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
          authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        },
      });
      return (credential as PublicKeyCredential).toJSON();
    },
    { staffId, bytes: [...challenge] },
  );
  const result = await verifyRegistrationResponse({
    response: registration,
    expectedChallenge: challenge.toString('base64url'),
    expectedOrigin: baseURL,
    expectedRPID: 'localhost',
    requireUserVerification: true,
  });
  expect(result.verified).toBe(true);
  const key = result.registrationInfo.credential;
  const chat = await db.$transaction(
    async (tx) => {
      const fixture = await privateChat(tx);
      await tx.staffAccount.create({
        data: {
          id: staffId,
          credentialId: key.id,
          publicKey: key.publicKey,
          role: 'owner',
          enabled: true,
          counter: key.counter,
        },
      });
      await tx.safetyReport.create({
        data: {
          id: reportId,
          source: 'message',
          sourceKey: randomUUIDv7(),
          reason: fixture.marker,
          reporterId: fixture.members[0],
          moderationCase: { create: { id: caseId, priority: 'STANDARD' } },
        },
      });
      return fixture;
    },
    { timeout: 30000 },
  );
  try {
    const containsPrivateData = (s: string) =>
      [chat.marker, chat.conversationId, ...chat.ciphertexts].some((value) => s.includes(value));
    await expect(page.locator('main')).toHaveAttribute('dir', 'rtl');
    if (Date.now() % 30000 > 19000) await page.waitForTimeout(30100 - (Date.now() % 30000));
    await page.getByLabel(staffText['ar-EG'].code).fill(currentCode());
    const login = page.waitForResponse((r) => r.url().endsWith('/admin/login'));
    await page.locator('button[type=submit]').click();
    expect((await login).status()).toBe(200);
    await expect(page.locator('nav button')).toHaveCount(staffSections.length);
    const checkScreen = async () => {
      await expect(page.locator('main [role=status]')).toHaveCount(0);
      await expect(page.locator('main [role=alert]')).toHaveCount(0);
      expect(containsPrivateData(await page.locator('body').innerText())).toBe(false);
    };
    for (const section of staffSections) {
      const label = staffLabels[section]![0];
      await page.locator('nav').getByRole('button', { name: label, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
      await checkScreen();
      if (section === 'moderation') {
        const row = page.locator('article').filter({ hasText: caseId });
        await row.getByRole('button').click();
        await expect(page.locator('article')).toHaveCount(1);
        await expect(page.locator('article')).toContainText(caseId);
        await checkScreen();
      }
    }
    await page.getByRole('button', { name: staffText['ar-EG'].exit }).click();
    await expect(page.locator('nav')).toHaveCount(0);
    await expect.poll(() => db.staffSession.count({ where: { staffId } })).toBe(0);
    const logs = await db.auditLog.findMany({
      where: { actorId: staffId },
      select: { action: true },
    });
    for (const section of staffSections)
      expect(
        logs.some((l) => l.action === 'staff.' + section + '.read'),
        section,
      ).toBe(true);
  } finally {
    await db.safetyReport.delete({ where: { id: reportId } });
    await db.conversation.delete({ where: { id: chat.conversationId } });
    await db.user.deleteMany({ where: { id: { in: chat.members } } });
    await db.staffAccount.delete({ where: { id: staffId } });
    await db.$disconnect();
  }
});
