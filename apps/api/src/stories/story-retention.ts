export const storyDay = 24 * 60 * 60 * 1000;

export function storyRetention(publishedAt: Date) {
  const expiresAt = new Date(publishedAt.getTime() + storyDay);
  const deleteAt = new Date(publishedAt);
  const originalDay = deleteAt.getUTCDate();
  deleteAt.setUTCDate(1);
  deleteAt.setUTCMonth(deleteAt.getUTCMonth() + 6);
  const endOfMonth = new Date(deleteAt);
  endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
  deleteAt.setUTCDate(Math.min(originalDay, endOfMonth.getUTCDate()));
  return { publishedAt, expiresAt, deleteAt };
}
