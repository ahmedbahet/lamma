import { expect, it } from 'vitest';
import { staffRoles, staffScope, staffSections } from '@lamma/permissions';
import { navigation } from './guard.repository';
const access = {
  owner: staffSections.join(' '),
  admin:
    'overview users moderation games questions communities rooms tournaments economy payments subscriptions campaigns support analytics infrastructure authentication configuration flags',
  moderator: 'users moderation communities rooms dating',
  games: 'moderation games questions tournaments',
  support: 'users payments subscriptions support',
  finance: 'users economy payments subscriptions',
  analyst: 'overview analytics',
  devops: 'infrastructure authentication configuration flags',
};
it.each(staffRoles)('limits navigation and endpoint guards for %s', (role) => {
  const expected = access[role].split(' ');
  expect(navigation({ role, id: 'staff' }).sections).toEqual(expected);
  for (const key of staffSections)
    expect(Boolean(staffScope(role, key))).toBe(expected.includes(key));
});
