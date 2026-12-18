import { featureEnabled } from '@lamma/config';
import type { database, Transaction } from '@lamma/database';
import { datingEnrollment, type DatingConsent } from '@lamma/validation';
import type { AgeAssuranceProvider } from './age-assurance';
import { enrollmentState } from './dating.policy';
import { datingAccount, recordAssurance, setEnrollment } from './dating.repository';

export class DatingService {
  constructor(
    readonly db: ReturnType<typeof database>,
    readonly provider: AgeAssuranceProvider | null,
  ) {}

  requireFeature() {
    if (!featureEnabled('dating') || !this.provider) throw Error('NOT_FOUND');
    return this.provider;
  }

  private async account(db: Transaction, id: string, now: Date) {
    const provider = this.requireFeature();
    const account = await datingAccount(db, id);
    if (!account) throw Error('DENIED');
    return { account, state: enrollmentState(account, provider.name, now) };
  }

  async enrollment(id: string) {
    const { state } = await this.account(this.db, id, new Date());
    return this.view(state);
  }

  async assure(id: string) {
    const provider = this.requireFeature();
    return this.db.$transaction(async (tx) => {
      const now = new Date();
      const { account, state } = await this.account(tx, id, now);
      if (
        !state.allowed ||
        !account.profile ||
        !(await provider.passes(account.profile.birthDate, now))
      )
        throw Error('DENIED');
      if (!state.assurancePassed) await recordAssurance(tx, id, provider.name, now);
      return this.view({ ...state, assurancePassed: true, eligible: state.safetyAcknowledged });
    });
  }

  async consent(id: string, input: DatingConsent) {
    this.requireFeature();
    return this.db.$transaction(async (tx) => {
      const now = new Date();
      const { state } = await this.account(tx, id, now);
      if (input.optedIn && (!state.allowed || !state.assurancePassed)) throw Error('DENIED');
      await setEnrollment(tx, id, now, input.optedIn ? input.safetyVersion : undefined);
      return this.view({
        ...state,
        optedIn: input.optedIn,
        safetyAcknowledged: input.optedIn,
        eligible: input.optedIn,
      });
    });
  }

  private view(state: ReturnType<typeof enrollmentState>) {
    return datingEnrollment.parse({
      optedIn: state.optedIn,
      safetyAcknowledged: state.safetyAcknowledged,
      assurancePassed: state.assurancePassed,
      eligible: state.eligible,
    });
  }
}
