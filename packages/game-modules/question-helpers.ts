import { normalizeArabic } from '@lamma/localization';

export function shuffle<T>(items: T[], random: () => number): T[] {
  const pool = items.slice(),
    result: T[] = [];
  while (pool.length) result.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  return result;
}

export function matchesChoice(option: string, key: string): boolean {
  return option === key;
}

export function matchesText(answer: string, accepted: readonly string[]): boolean {
  const normalize = (text: string) =>
    normalizeArabic(text).toLocaleLowerCase('en').replace(/ة/gu, 'ه');
  const value = normalize(answer);
  return value.length > 0 && accepted.some((item) => normalize(item) === value);
}
