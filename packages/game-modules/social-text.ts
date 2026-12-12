import { normalizeArabic } from '@lamma/localization';

const blocked = new Set(['fuck', 'fucking', 'shit', 'bitch', 'كس', 'كسمك', 'عرص', 'شرموطه']);

export function allowedSocialText(input: string) {
  const tokens = normalizeArabic(input.normalize('NFKC').toLowerCase())
    .replace(/ة/g, 'ه')
    .match(/[\p{L}\p{N}]+/gu);
  return !!tokens && !tokens.some((token) => blocked.has(token)) && !/[\p{Cf}\p{Cc}]/u.test(input);
}
