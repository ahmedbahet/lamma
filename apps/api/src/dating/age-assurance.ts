import { adultAt } from './dating.policy';

export interface AgeAssuranceProvider {
  readonly name: string;
  passes(birthDate: Date, now: Date): Promise<boolean>;
}

export class MockAgeAssuranceProvider implements AgeAssuranceProvider {
  readonly name = 'mock';

  constructor(mode: string = process.env.NODE_ENV ?? 'development') {
    if (mode === 'production') throw Error('Mock age assurance is forbidden in production');
  }

  async passes(birthDate: Date, now: Date) {
    return adultAt(birthDate, now);
  }
}
