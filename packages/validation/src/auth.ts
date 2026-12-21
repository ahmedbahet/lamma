import { z } from 'zod';
import { username } from './username';
export * from './username';
export const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
export const purpose = z.enum(['register', 'login', 'phone_change', 'recovery']);
const empty = z.strictObject({});
const challenge = z.strictObject({ id: z.uuidv7(), purpose });
const password = z.string().min(1).max(1024);
const newPassword = password.refine((value) => Array.from(value).length >= 15);
export const register = z
  .strictObject({
    id: z.uuidv7(),
    privateName: z.string().trim().min(1).max(120),
    displayName: z.string().trim().min(1).max(60),
    username,
    birthDate: z.iso.date().refine((d) => d < new Date().toISOString().slice(0, 10)),
    email: z.email().max(254),
    password: newPassword,
    confirmPassword: newPassword,
    terms: z.literal(true),
    privacy: z.literal(true),
    marketing: z.boolean(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'] });
const mode = z.enum(['register', 'login']);
const encoded = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .max(65536);
const credential = z.looseObject({
  id: encoded,
  rawId: encoded,
  type: z.literal('public-key'),
  clientExtensionResults: z.record(z.string(), z.json()),
  response: z.looseObject({
    clientDataJSON: encoded,
    authenticatorData: encoded.optional(),
    signature: encoded.optional(),
    attestationObject: encoded.optional(),
    userHandle: encoded.nullish(),
    transports: z.array(z.string()).optional(),
  }),
});
export const authRequests = {
  'passkeys/options': z.strictObject({ mode, password: password.optional() }),
  'passkeys/complete': z.strictObject({ mode, credential }),
  bootstrap: empty,
  'verification/start': z.strictObject({ phone, purpose }),
  'verification/status': challenge,
  'verification/complete': challenge.extend({ password: password.optional() }),
  'verification/mock': challenge.extend({ code: z.string().regex(/^LM-[\w-]{22}$/) }),
  register,
  username: z.strictObject({ username, password }),
  login: z.strictObject({ phone, password }),
  logout: z.strictObject({ all: z.boolean().optional() }),
  sessions: z.strictObject({
    cursor: z.uuidv7().optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }),
  'sessions/revoke': z.strictObject({ id: z.uuidv7() }),
  'recovery/start': z.strictObject({ phone }),
  'recovery/complete': z
    .strictObject({ id: z.uuidv7(), password: newPassword, confirmPassword: newPassword })
    .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'] }),
  'email/start': empty,
  'email/complete': z.strictObject({ code: z.string().regex(/^[\w-]{22}$/) }),
  'email/change/start': z.strictObject({ email: z.email().max(254) }),
  'email/change/complete': z.strictObject({ id: z.uuidv7(), code: z.string().regex(/^[\w-]{22}$/), password }),
};
const ok = z.strictObject({ ok: z.literal(true) });
const issued = z.strictObject({
  id: z.uuidv7(),
  expiresAt: z.iso.datetime(),
  code: z.string(),
  mock: z.boolean(),
  recipient: z.string().nullable(),
});
export const authResponses = {
  'passkeys/options': z.looseObject({ challenge: encoded, timeout: z.number().optional() }),
  'passkeys/complete': ok,
  bootstrap: z.strictObject({ csrf: z.string(), authenticated: z.boolean(), mock: z.boolean() }),
  'verification/start': issued,
  'recovery/start': issued,
  'verification/status': z.strictObject({
    status: z.enum(['pending', 'verified', 'expired']),
    phone: phone.optional(),
  }),
  'verification/complete': z.strictObject({ next: z.enum(['register', 'home', 'reset', 'login']) }),
  'verification/mock': ok,
  register: ok,
  login: ok,
  username: ok,
  logout: ok,
  sessions: z.strictObject({
    items: z.array(
      z.strictObject({
        id: z.uuidv7(),
        current: z.boolean(),
        createdAt: z.iso.datetime(),
        expiresAt: z.iso.datetime(),
      }),
    ),
    nextCursor: z.uuidv7().nullable(),
  }),
  'sessions/revoke': ok,
  'recovery/complete': ok,
  'email/start': z.strictObject({ mockCode: z.string().optional() }),
  'email/complete': ok,
  'email/change/start': z.strictObject({ id: z.uuidv7(), mockCode: z.string().regex(/^[\w-]{22}$/) }),
  'email/change/complete': ok,
};
export type Operation = keyof typeof authRequests;
export type AuthInput<K extends Operation> = z.output<(typeof authRequests)[K]>;
export type AuthResult<K extends Operation> = z.output<(typeof authResponses)[K]>;
export const operations = Object.keys(authRequests) as Operation[];
export const isRead = (key: Operation) =>
  ['bootstrap', 'sessions', 'verification/status'].includes(key);
export const authPaths = Object.fromEntries(
  operations.map((key) => {
    const request = z.toJSONSchema(authRequests[key], { io: 'input' });
    const response = z.toJSONSchema(
      z.strictObject({ data: authResponses[key], requestId: z.uuidv7() }),
    );
    return [
      '/api/v1/auth/' + key,
      {
        [isRead(key) ? 'get' : 'post']: {
          operationId: key.replace('/', '_'),
          ...(isRead(key)
            ? {
                parameters: Object.entries(request.properties ?? {}).map(([name, schema]) => ({
                  name,
                  in: 'query',
                  schema,
                  required: request.required?.includes(name),
                })),
              }
            : {
                requestBody: {
                  required: true,
                  content: { 'application/json': { schema: request } },
                },
              }),
          responses: {
            200: { description: 'Success', content: { 'application/json': { schema: response } } },
          },
        },
      },
    ];
  }),
);
