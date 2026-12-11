import { it, expect } from 'vitest';
import { fixture } from './profile-fixture';
import { randomUUIDv7 } from 'node:crypto';
it('requires fresh admin MFA and deduplicates concurrent imports', async () => {
  const f = await fixture(),
    a = await f.account();
  const prompt = randomUUIDv7();
  const send = () =>
    a.request('admin/questions/import', 'POST', {
      locale: 'ar-EG',
      data: [
        {
          prompt,
          a: '1',
          b: '2',
          c: '3',
          d: '4',
          correct: 'a',
          category: 'numbers',
          difficulty: 'easy',
          source: prompt,
        },
      ],
    });
  try {
    expect((await send()).status).toBe(403);
    const session = await f.db.session.findFirstOrThrow({ where: { userId: a.id } });
    await f.db
      .$executeRaw`INSERT INTO question_import_grants VALUES (${session.id}::uuid,'admin',now()-interval '11 minutes')`;
    expect((await send()).status).toBe(403);
    await f.db
      .$executeRaw`UPDATE question_import_grants SET mfa_at=now() WHERE session_id=${session.id}::uuid`;
    const replies = await Promise.all([send(), send()]);
    expect(
      await Promise.all(replies.map(async (r) => (await r.json()).data.inserted)).then((x) =>
        x.sort(),
      ),
    ).toEqual([0, 1]);
    expect(
      await f.db.questionBank.count({ where: { source: prompt, status: 'pending_review' } }),
    ).toBe(1);
    expect(
      await f.db.auditLog.count({ where: { actorId: a.id, action: 'questions.import' } }),
    ).toBe(2);
    expect(
      await f.db.questionBank.count({
        where: { importKey: { startsWith: 'p05-seed-' }, status: 'pending_review' },
      }),
    ).toBe(50);
  } finally {
    await f.db.questionBank.deleteMany({ where: { source: prompt } });
    await f.db.auditLog.deleteMany({ where: { actorId: a.id } });
    await f.close();
  }
});
