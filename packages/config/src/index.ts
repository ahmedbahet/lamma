export const bindHost = () => process.env.CONTAINER_NETWORK === 'private' ? '0.0.0.0' : '127.0.0.1';
export {pageHeaders} from './headers';
import { z } from 'zod';
import { validWebOrigin } from './web-origin';
export { acceptsWebOrigin } from './web-origin';
export { experienceLevel } from './progression';
export const ports = {
  web: 3000,
  admin: 3001,
  api: 4000,
  realtime: 4001,
  'game-runtime': 4002,
  worker: 4003,
  'media-worker': 4004,
  scheduler: 4005,
  'auth-gateway': 4006,
} as const;
export type Service = keyof typeof ports;
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    WEB_URL: z.string().refine(validWebOrigin).default('http://localhost:3000'),
    ADMIN_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:3001'),
    API_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:4000'),
    REALTIME_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:4001'),
    VERIFICATION_PROVIDER: z.enum(['mock', 'disabled', 'whatsapp']).default('mock'),
    WHATSAPP_RECIPIENT: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_APP_SECRET: z.string().optional(),
    PAYMENT_PROVIDER: z.enum(['mock', 'disabled']).default('mock'),
    PAYMENTS_ENABLED: z.enum(['true', 'false']).optional(),
    AGE_ASSURANCE_PROVIDER: z.enum(['mock', 'disabled']).default('mock'),
    VAPID_PUBLIC_KEY: z
      .string()
      .regex(/^[\w-]{87}$/)
      .optional(),
    VAPID_PRIVATE_KEY: z
      .string()
      .regex(/^[\w-]{43}$/)
      .optional(),
    VAPID_SUBJECT: z
      .string()
      .regex(/^mailto:[^\s@]+@[^\s@]+$/)
      .optional(),
    EMAIL_PROVIDER: z.enum(['local', 'mock', 'disabled']).default('local'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
    REDIS_QUEUE_URL: z.url({ protocol: /^rediss?$/ }).optional(),
    LIVEKIT_API_URL: z.url({ protocol: /^https?$/ }).optional(),
    LIVEKIT_URL: z.url({ protocol: /^wss?$/ }).optional(),
    LIVEKIT_API_KEY: z.string().optional(),
    LIVEKIT_API_SECRET: z.string().optional(),
    CALLS_ENABLED: z.enum(['true', 'false']).optional(),
    VOICE_ROOMS_ENABLED: z.enum(['true', 'false']).optional(),
  })
  .refine(
    (e) => !!e.LIVEKIT_API_KEY === !!e.LIVEKIT_API_SECRET,
    'LiveKit credentials are incomplete',
  )
  .refine(
    (e) =>
      e.VERIFICATION_PROVIDER !== 'whatsapp' ||
      (!!e.WHATSAPP_APP_SECRET &&
        !!e.WHATSAPP_PHONE_NUMBER_ID &&
        /^[1-9]\d{7,14}$/.test(e.WHATSAPP_RECIPIENT ?? '')),
    'WhatsApp configuration missing',
  )
  .refine(
    (e) =>
      e.NODE_ENV !== 'production' ||
      [
        e.VERIFICATION_PROVIDER === 'whatsapp' ? 'disabled' : e.VERIFICATION_PROVIDER,
        e.PAYMENT_PROVIDER,
        e.AGE_ASSURANCE_PROVIDER,
        e.EMAIL_PROVIDER,
      ].every((v) => v === 'disabled'),
    'Local providers are forbidden in production',
  );
export function environment(
  service: Service,
  env: Record<string, string | undefined> = process.env,
) {
  const result = schema.safeParse(env);
  const key = service.toUpperCase().replaceAll('-', '_') + '_PORT';
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .safeParse(env[key] ?? ports[service]);
  if (!result.success || !port.success) throw new Error('Invalid service environment: ' + service);
  return { ...result.data, port: port.data };
}

export const productionDefaults = Object.freeze({
  dating: false,
  payments: false,
  calls: false,
  voice_rooms: false,
});

export function featureEnabled(
  feature: keyof typeof productionDefaults,
  env: Record<string, unknown> = process.env,
) {
  if (env.NODE_ENV === 'production') return productionDefaults[feature];
  if (feature === 'payments')
    return (
      (env.PAYMENT_PROVIDER ?? 'mock') === 'mock' && (env.PAYMENTS_ENABLED ?? 'true') === 'true'
    );
  if (feature === 'calls') return (env.CALLS_ENABLED ?? 'true') === 'true';
  if (feature === 'voice_rooms') return (env.VOICE_ROOMS_ENABLED ?? 'true') === 'true';
  if (feature === 'dating') return (env.AGE_ASSURANCE_PROVIDER ?? 'mock') === 'mock';
  return productionDefaults[feature];
}

export function liveKitConfig(env: ReturnType<typeof environment>) {
  if (!featureEnabled('calls', env) && !featureEnabled('voice_rooms', env)) return null;
  if (env.NODE_ENV === 'production') {
    const {
      LIVEKIT_API_URL: apiUrl,
      LIVEKIT_URL: socketUrl,
      LIVEKIT_API_KEY: key,
      LIVEKIT_API_SECRET: secret,
    } = env;
    if (!apiUrl?.startsWith('https://') || !socketUrl?.startsWith('wss://') || !key || !secret)
      throw Error('Invalid service environment: LiveKit');
    return { apiUrl, socketUrl, key, secret };
  }
  return {
    apiUrl: env.LIVEKIT_API_URL ?? 'http://127.0.0.1:7880',
    socketUrl: env.LIVEKIT_URL ?? 'ws://127.0.0.1:7880',
    key: env.LIVEKIT_API_KEY || 'devkey',
    secret: env.LIVEKIT_API_SECRET || 'secret',
  };
}

export const feedWeights = {
  connections: 30,
  interests: 25,
  games: 20,
  recency: 15,
  relevance: 10,
} as const;

export const datingWeights = { interests: 30, values: 30, lifestyle: 25, games: 15 } as const;
