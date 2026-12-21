import { createHash } from 'node:crypto';
import { allows } from '@lamma/permissions';
import { rows, imported, type ImportInput } from '@lamma/validation';
import type { Transaction } from '@lamma/database';
export function parseCSV(csv: string) {
  const records: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false,
    closed = false;
  const invalid = (): never => {
    throw Error('INVALID_INPUT');
  };
  for (let i = 0; i <= csv.length; i++) {
    const c = csv[i] ?? '\n';
    if (quoted) {
      if (c !== '"') cell += c;
      else if (csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(cell);
      cell = '';
      closed = false;
      if (c !== ',') {
        if (c === '\r' && csv[i + 1] === '\n') i++;
        if (row.length > 1 || row[0]) records.push(row);
        row = [];
      }
    } else if (closed) invalid();
    else if (c === '"') {
      if (cell) invalid();
      quoted = true;
    } else cell += c;
  }
  const header = records.shift() ?? [];
  if (
    quoted ||
    header.join(',') !== 'prompt,a,b,c,d,correct,category,difficulty,source' ||
    header.length !== 9
  )
    invalid();
  const parsed = rows.safeParse(
    records.map((values) => {
      if (values.length !== header.length) invalid();
      return Object.fromEntries(header.map((k, i) => [k, values[i]]));
    }),
  );
  return parsed.success ? parsed.data : invalid();
}
export async function importQuestions(
  tx: Transaction,
  id: string,
  sessionId: string,
  input: ImportInput,
) {
  const user = await tx.user.findUniqueOrThrow({ where: { id } });
  const game = await tx.gameDefinition.findUniqueOrThrow({ where: { slug: 'egyptian-trivia' } });
  const grants = await tx.$queryRaw<
    { role: 'admin' }[]
  >`SELECT g.role FROM question_import_grants g JOIN sessions s ON g.session_id=s.id WHERE s.id=${sessionId}::uuid AND s.user_id=${id}::uuid AND s.revoked_at IS NULL AND s.expires_at>now() AND g.mfa_at BETWEEN now()-interval '10 minutes' AND now() FOR SHARE`;
  if (
    !grants[0] ||
    !allows({ ...user, staff: { role: grants[0].role, mfa: true } }, 'review', {
      ownerId: game.id,
      blocked: false,
    })
  )
    throw Error('DENIED');
  return storeQuestions(tx, id, input, game);
}
export async function storeQuestions(
  tx: Transaction,
  id: string,
  input: ImportInput,
  game: { id: string },
) {
  const data = typeof input.data === 'string' ? parseCSV(input.data) : input.data;
  const keyed = data.map(({ category, difficulty, source, ...content }) => ({
    category,
    difficulty,
    source,
    content,
    importKey: createHash('sha256')
      .update(JSON.stringify([input.locale, content.prompt]))
      .digest('hex'),
  }));
  const created = await tx.questionBank.createManyAndReturn({
    data: keyed
      .map(({ importKey, category, difficulty, source }) => ({
        importKey,
        category,
        difficulty,
        source,
        definitionId: game.id,
        status: 'pending_review',
      }))
      .sort((a, b) => a.importKey.localeCompare(b.importKey)),
    skipDuplicates: true,
  });
  await tx.questionTranslation.createMany({
    data: created.map((q) => ({
      questionId: q.id,
      locale: input.locale,
      content: keyed.find((k) => k.importKey === q.importKey)!.content,
    })),
  });
  await tx.auditLog.create({
    data: { action: 'questions.import', resourceId: game.id, actorId: id },
  });
  return imported.parse({ inserted: created.length });
}
