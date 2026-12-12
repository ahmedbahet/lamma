import { expect, it } from 'vitest';
import { visiblePage } from './social-pagination';
it('pages over hidden records without exposing their cursor or skipping visible records', async () => {
  const ids = Array.from({ length: 53 }, (_, i) => String(i).padStart(3, '0'));
  const fetch = async (cursor?: string) => ids.filter((id) => !cursor || id > cursor).slice(0, 50);
  const project = async (id: string) => (Number(id) < 50 ? undefined : id);
  const first = await visiblePage({ limit: 1 }, fetch, (id) => id, project);
  expect(first).toEqual({ items: ['050'], nextCursor: '050' });
  expect(
    await visiblePage({ limit: 1, cursor: first.nextCursor! }, fetch, (id) => id, project),
  ).toEqual({ items: ['051'], nextCursor: '051' });
});
