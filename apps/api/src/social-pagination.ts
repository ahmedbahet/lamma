export type PageQuery = { cursor?: string; limit: number };
export async function visiblePage<T, U>(
  query: PageQuery,
  fetch: (cursor?: string) => Promise<T[]>,
  key: (item: T) => string,
  project: (item: T) => Promise<U | undefined>,
) {
  const rows: { key: string; item: U }[] = [];
  let cursor = query.cursor;
  for (;;) {
    const batch = await fetch(cursor);
    for (const row of batch) {
      const item = await project(row);
      if (item !== undefined) rows.push({ key: key(row), item });
      if (rows.length > query.limit)
        return {
          items: rows.slice(0, query.limit).map((v) => v.item),
          nextCursor: rows[query.limit - 1]!.key,
        };
    }
    if (batch.length < 50) return { items: rows.map((v) => v.item), nextCursor: null };
    cursor = key(batch[batch.length - 1]!);
  }
}
