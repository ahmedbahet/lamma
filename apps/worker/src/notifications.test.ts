import { it, expect } from 'vitest';
import { defaults, preferences, endpoint } from '@lamma/validation';
import { eligible, quietUntil } from './notifications';
it('keeps security in-app and respects disabled categories and conversation mutes', () => {
  const p = preferences.parse({
    ...defaults,
    disabled: ['games'],
    mutedConversations: ['01930123-4567-7890-8123-456789abcdef'],
  });
  expect(eligible(p, 'games')).toBe(false);
  expect(eligible(p, 'messaging', p.mutedConversations[0])).toBe(false);
  expect(eligible(p, 'security')).toBe(true);
  expect(preferences.safeParse({ ...p, disabled: ['security'] }).success).toBe(false);
});
it('handles inclusive starts, exclusive ends and midnight UTC', () => {
  const p = { ...defaults, quiet: { start: 1320, end: 420 } };
  const when = (time: string) => new Date('2026-01-02T' + time + ':00Z');
  expect(quietUntil(p, when('22:00')).toISOString()).toBe('2026-01-03T07:00:00.000Z');
  expect(quietUntil(p, when('06:59'))).toEqual(when('07:00'));
  expect(quietUntil(p, when('07:00'))).toEqual(when('07:00'));
  expect(quietUntil({ ...p, quiet: { start: 600, end: 630 } }, when('10:15'))).toEqual(
    when('10:30'),
  );
});
it('never requests arbitrary push hosts', () => {
  for (const url of [
    'https://127.0.0.1/admin',
    'https://fcm.googleapis.com.evil.test/x',
    'https://evil@fcm.googleapis.com/x',
    'http://fcm.googleapis.com/x',
  ])
    expect(endpoint.safeParse(url).success).toBe(false);
});
