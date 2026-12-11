import { z } from 'zod';
import { categories } from '@lamma/event-contracts';
import { operation } from './profiles';
const minute = z.int().min(0).max(1439);
export const preferences = z.strictObject({
  disabled: z.array(z.enum(categories).exclude(['security'])).max(8),
  email: z.boolean(),
  push: z.boolean(),
  mutedConversations: z.array(z.uuidv7()).max(500),
  quiet: z
    .strictObject({ start: minute, end: minute })
    .refine((q) => q.start !== q.end)
    .nullable(),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  disabled: [],
  email: false,
  push: false,
  mutedConversations: [],
  quiet: null,
};
export const inboxQuery = z.strictObject({ cursor: z.uuidv7().optional() });
const notice = z.strictObject({
  id: z.uuidv7(),
  category: z.enum(categories),
  kind: z.enum(['login', 'update']),
  createdAt: z.iso.datetime(),
  read: z.boolean(),
});
export const inbox = z.strictObject({
  items: z.array(notice).max(25),
  nextCursor: z.uuidv7().nullable(),
  unread: z.int().nonnegative(),
  preferences,
  publicKey: z.string().nullable(),
});
export type Inbox = z.infer<typeof inbox>;
export const endpoint = z
  .string()
  .max(2048)
  .url()
  .refine((s) => {
    try {
      const u = new URL(s);
      return (
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        !u.port &&
        !u.hash &&
        u.pathname.length > 1 &&
        (['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(
          u.hostname,
        ) ||
          u.hostname.endsWith('.notify.windows.com'))
      );
    } catch {
      return false;
    }
  });
export const pushDevice = z.strictObject({
  endpoint,
  p256dh: z.string().regex(/^[\w-]{87}$/),
  auth: z.string().regex(/^[\w-]{22}$/),
});
export const noticeIntent = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('preferences'), settings: preferences }),
  z.strictObject({ action: z.enum(['read', 'clear']), id: z.uuidv7() }),
  z.strictObject({ action: z.literal('subscribe'), device: pushDevice }),
  z.strictObject({ action: z.literal('unsubscribe'), endpoint }),
]);
export type NoticeIntent = z.infer<typeof noticeIntent>;
export const noticeResult = z.strictObject({ ok: z.literal(true) });
export const notificationPaths = {
  '/api/v1/notifications': {
    get: {
      ...operation('inbox', inbox),
      parameters: [{ name: 'cursor', in: 'query', schema: z.toJSONSchema(z.uuidv7()) }],
    },
    post: operation('notifications', noticeResult, noticeIntent),
  },
};
