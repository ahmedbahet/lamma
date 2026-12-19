import { z } from 'zod';
import { cosmeticCode } from './cosmetics';
import { profileReportInput } from './reporting';
export const audience = z.enum(['PUBLIC', 'PRIVATE', 'FRIENDS']);
export const fieldNames = [
  'age',
  'gender',
  'bio',
  'city',
  'interests',
  'friends',
  'friendsList',
  'joined',
  'online',
  'lastSeen',
  'xp',
  'level',
  'games',
  'wins',
  'achievements',
  'avatar',
  'gallery',
  'title',
] as const;
export const visibility = z.partialRecord(z.enum(fieldNames), audience);
const editable = z.strictObject({
  displayName: z.string().trim().min(1).max(60),
  privateName: z.string().trim().min(1).max(120),
  bio: z.string().trim().max(500),
  city: z.string().trim().max(80),
  gender: z.string().trim().max(40),
  interests: z.array(z.string().trim().min(1).max(40)).max(20),
  theme: z.enum(['system', 'dark', 'light']),
  audience,
  fields: visibility,
});
export const profilePatch = editable.partial().refine((v) => Object.keys(v).length > 0);
export type ProfilePatch = z.infer<typeof profilePatch>;
const count = z.number().int().nonnegative();
export const profileView = editable.partial().extend({
  username: z.string(),
  displayName: z.string(),
  self: z.boolean(),
  title: z.string().optional(),
  age: count.optional(),
  friends: count.optional(),
  games: count.optional(),
  wins: count.optional(),
  xp: count.optional(),
  level: count.optional(),
  joined: z.iso.datetime().optional(),
  lastSeen: z.iso.datetime().optional(),
  verified: z.array(z.enum(['phone', 'email'])).optional(),
  cosmetics: z.array(cosmeticCode).max(4).optional(),
  plusAppearance: z.literal(true).optional(),
});
export type ProfileView = z.infer<typeof profileView>;
export const handle = z.string().min(1).max(24);
export const empty = z.strictObject({});
export function operation(id: string, response: z.ZodType, body?: z.ZodType) {
  const json = (s: z.ZodType) => ({
    'application/json': { schema: z.toJSONSchema(s, { io: 'input' }) },
  });
  return {
    operationId: id,
    ...(body ? { requestBody: { required: true, content: json(body) } } : {}),
    responses: {
      200: {
        description: 'Success',
        content: json(z.strictObject({ data: response, requestId: z.uuidv7() })),
      },
    },
  };
}
export const profilePaths = {
  '/api/v1/profiles/{username}/report': {
    post: {
      ...operation('reportProfile', z.strictObject({ ok: z.literal(true) }), profileReportInput),
      parameters: [{ name: 'username', in: 'path', required: true, schema: z.toJSONSchema(handle) }],
    },
  },
  '/api/v1/profiles/me': {
    get: operation('myProfile', profileView),
    patch: operation('editProfile', profileView, profilePatch),
  },
  '/api/v1/profiles/{username}': {
    get: {
      ...operation('viewProfile', profileView),
      parameters: [
        { name: 'username', in: 'path', required: true, schema: z.toJSONSchema(handle) },
      ],
    },
  },
};
