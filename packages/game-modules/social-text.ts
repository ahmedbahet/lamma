import { normalizeArabic } from '@lamma/localization';

const blocked = new Set(['fuck', 'fucking', 'shit', 'bitch', 'كس', 'كسمك', 'عرص', 'شرموطه']);
const abusive = ['kill yourself', 'go die', 'اقتل نفسك', 'موت نفسك'];

export function allowedSocialText(input: string) {
  const tokens = normalizeArabic(input.normalize('NFKC').toLowerCase())
    .replace(/ة/g, 'ه')
    .match(/[\p{L}\p{N}]+/gu);
  if (!tokens || /[\p{Cf}\p{Cc}]/u.test(input) || tokens.some((token) => blocked.has(token)))
    return false;
  const phrase = ' ' + tokens.join(' ') + ' ';
  return !abusive.some((item) => phrase.includes(' ' + item + ' '));
}
