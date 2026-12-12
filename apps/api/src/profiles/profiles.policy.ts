import { allows, type Subject } from '@lamma/permissions';
import { visibility, type ProfilePatch } from '@lamma/validation';
import type { Profile } from './profiles.repository';
export function access(
  a: Subject,
  p: Profile,
  field?: keyof NonNullable<ProfilePatch['fields']>,
  friends = false,
) {
  const audience = field
    ? (visibility.parse(p.privacy?.fields ?? {})[field] ?? 'PRIVATE')
    : (p.privacy?.audience ?? 'PUBLIC');
  return (
    ['ACTIVE', 'RESTRICTED'].includes(p.user.state) &&
    allows(a, 'profile', {
      ownerId: p.userId,
      audience,
      friends,
      blocked: !!(p.user.incomingBlocks.length || p.user.outgoingBlocks.length),
    })
  );
}
