import { mayUseFeature } from '@lamma/permissions';

export function eligibleRoomAdult(
  account: {
    state: string;
    restrictedFeatures: readonly string[];
    profile: { birthDate: Date } | null;
  },
  now = new Date(),
) {
  const cutoff = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
  return (
    !!account.profile &&
    account.profile.birthDate <= cutoff &&
    mayUseFeature(account, 'voice_rooms')
  );
}

export function isRoomStaff(role: string | undefined) {
  return role === 'HOST' || role === 'CO_HOST' || role === 'MODERATOR';
}
