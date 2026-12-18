import { z } from 'zod';
import { operation } from './profiles';

export const datingSafetyVersion = 1;
export const datingEnrollment = z.strictObject({
  optedIn: z.boolean(),
  safetyAcknowledged: z.boolean(),
  assurancePassed: z.boolean(),
  eligible: z.boolean(),
});
export const mockDatingAssurance = z.strictObject({ syntheticAccount: z.literal(true) });
export const datingConsent = z.discriminatedUnion('optedIn', [
  z.strictObject({ optedIn: z.literal(false) }),
  z.strictObject({ optedIn: z.literal(true), safetyVersion: z.literal(datingSafetyVersion) }),
]);
export type DatingConsent = z.infer<typeof datingConsent>;

export const datingPaths = {
  '/api/v1/dating/enrollment': {
    get: operation('datingEnrollment', datingEnrollment),
    put: operation('setDatingConsent', datingEnrollment, datingConsent),
  },
  '/api/v1/dating/assurance/mock': {
    post: operation('verifySyntheticDatingAccount', datingEnrollment, mockDatingAssurance),
  },
};
