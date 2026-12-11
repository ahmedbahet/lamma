import { create } from 'zustand';
import type { AuthInput, AuthResult } from '@lamma/validation';
type Check = AuthResult<'verification/start'> & AuthInput<'verification/start'>;
export const useChallenge = create<{ check?: Check; set: (check?: Check) => void }>((set) => ({
  set: (check) => set({ check }),
}));
