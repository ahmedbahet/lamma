import * as webpush from 'web-push';
import { environment } from '@lamma/config';
import { pushDevice } from '@lamma/validation';
type Device = ReturnType<typeof pushDevice.parse>;
export interface EmailProvider {
  send(to: string, id: string): Promise<void>;
}
export interface Providers {
  email?: EmailProvider;
  push?: { send(device: Device, id: string, ttl: number): Promise<'sent' | 'gone'> };
}
export function localProviders(): Providers {
  const env = environment('worker');
  const providers: Providers = {};
  if (env.EMAIL_PROVIDER === 'local')
    providers.email = {
      async send(to, id) {
        const result = await fetch('http://127.0.0.1:8025/api/v1/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            From: { Email: 'alerts@lamma.test' },
            To: [{ Email: to }],
            Subject: 'لَمّة · Lamma',
            Text: 'لديك إشعار جديد في لَمّة.\nYou have a new notification in Lamma.',
            Headers: { 'Message-ID': '<' + id + '@lamma.test>' },
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!result.ok) throw Error('SEND_FAILED');
      },
    };
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = env;
  if (publicKey && privateKey && subject)
    providers.push = {
      async send(data, id, ttl) {
        const { endpoint, p256dh, auth } = pushDevice.parse({
          endpoint: data.endpoint,
          auth: data.auth,
          p256dh: data.p256dh,
        });
        try {
          await webpush.sendNotification(
            { endpoint, keys: { p256dh, auth } },
            JSON.stringify({ id }),
            {
              vapidDetails: { subject, publicKey, privateKey },
              timeout: 5000,
              TTL: Math.min(ttl, 86400),
              topic: id.replaceAll('-', ''),
            },
          );
          return 'sent';
        } catch (e) {
          if (e instanceof webpush.WebPushError && [404, 410].includes(e.statusCode)) return 'gone';
          throw Error('SEND_FAILED');
        }
      },
    };
  return providers;
}
