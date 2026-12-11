import { z } from 'zod';
const reserved = new Set([
  'admin',
  'administrator',
  'moderator',
  'staff',
  'support',
  'security',
  'lamma',
  'official',
  'system',
  'root',
  'help',
  'api',
  'auth',
  'لمة',
  'لمه',
  'الدعم',
  'ادارة',
  'اداره',
  'المشرف',
]);
export function usernameKey(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[أإآٱ]/gu, 'ا')
    .replace(/ى/gu, 'ي')
    .replace(/[٠-٩]/gu, (d) => String(d.charCodeAt(0) - 1632));
}
export function supportedUsername(value: string) {
  if (
    value !== value.normalize('NFKC') ||
    !(/^[a-zA-Z0-9_]+$/.test(value) || /^[ء-غف-ي٠-٩0-9_]+$/u.test(value))
  )
    return false;
  const key = usernameKey(value);
  if (!/[a-zء-غف-ي]/u.test(key)) return false;
  const skeleton = key
    .replaceAll('_', '')
    .replaceAll('0', 'o')
    .replaceAll('1', 'i')
    .replaceAll('4', 'a')
    .replaceAll('3', 'e')
    .replaceAll('5', 's');
  return !reserved.has(skeleton) && !reserved.has(skeleton.replace(/^i/, 'l'));
}
export const username = z.string().min(3).max(24).refine(supportedUsername);
