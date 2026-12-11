import { submit } from './api';
import type { AuthInput } from '@lamma/validation';
export async function passkey(mode: 'register' | 'login', password?: string) {
  const { startRegistration, startAuthentication } = await import('@simplewebauthn/browser');
  const optionsJSON = await submit('passkeys/options', { mode, password });
  const credential =
    mode === 'register'
      ? await startRegistration({
          optionsJSON: optionsJSON as unknown as Parameters<
            typeof startRegistration
          >[0]['optionsJSON'],
        })
      : await startAuthentication({
          optionsJSON: optionsJSON as unknown as Parameters<
            typeof startAuthentication
          >[0]['optionsJSON'],
        });
  await submit('passkeys/complete', {
    mode,
    credential: credential as unknown as AuthInput<'passkeys/complete'>['credential'],
  });
}
