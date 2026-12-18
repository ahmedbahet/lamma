import { allows, mayUseFeature } from '@lamma/permissions';
import { datingSafetyVersion } from '@lamma/validation';

export function adultAt(birthDate: Date, now: Date) {
  const adultBirthday = new Date(birthDate);
  adultBirthday.setUTCFullYear(birthDate.getUTCFullYear() + 18);
  return adultBirthday <= now;
}

export function enrollmentState(
  account: {
    id: string;
    state: string;
    restrictedFeatures: readonly string[];
    profile: { birthDate: Date } | null;
    ageAssurance: { provider: string } | null;
    datingEnrollment: { safetyVersion: number } | null;
  },
  provider: string | undefined,
  now: Date,
) {
  const own = allows(account, 'edit', { ownerId: account.id, blocked: false });
  const adult = account.profile !== null && adultAt(account.profile.birthDate, now);
  const allowed = own && adult && mayUseFeature(account, 'dating');
  const optedIn = account.datingEnrollment !== null;
  const safetyAcknowledged = account.datingEnrollment?.safetyVersion === datingSafetyVersion;
  const assurancePassed = !!provider && account.ageAssurance?.provider === provider && adult;
  return {
    allowed,
    optedIn,
    safetyAcknowledged,
    assurancePassed,
    eligible: allowed && safetyAcknowledged && assurancePassed,
  };
}
