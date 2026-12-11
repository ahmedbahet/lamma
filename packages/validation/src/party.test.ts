import { it, expect } from 'vitest';
import { partyView } from './games';
import { randomUUIDv7 } from 'node:crypto';
it('rejects server-only fields on a player view', () => {
  const subject = randomUUIDv7();
  const data = {
    ar: 'س',
    en: 'Q',
    options: [...'abcd'].map((id) => ({ id, label: id })),
    scores: { [subject]: 0 },
    subject,
    answered: false,
  };
  expect(partyView.safeParse(data).success).toBe(true);
  for (const key of ['key', 'deck', 'answers', 'remaining', 'secret'])
    expect(partyView.safeParse({ ...data, [key]: 'a' }).success).toBe(false);
});
