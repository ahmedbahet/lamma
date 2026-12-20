import { randomUUIDv7 } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { apiError } from '@lamma/validation';
import { digest } from '../auth/challenge.service';
import { RiskRepository } from '../auth/risk.repository';
import type { SessionService } from '../auth/session.service';
import { requireActor } from '../auth/auth.policy';
export type Request = IncomingMessage & {
  body: unknown;
  query: unknown;
  params: Record<string, string>;
};
export type Response = ServerResponse;
export function validated<T>(
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } },
  value: unknown,
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw Error('INVALID_INPUT');
  return parsed.data;
}
export async function respond(
  sessions: SessionService,
  req: Request,
  res: Response,
  run: (id: string, guest: boolean, sessionId: string) => Promise<unknown>,
  allowGuest = false,
) {
  res.statusCode = 200;
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  const requestId = randomUUIDv7();
  try {
    const s = await sessions.authenticate(req);
    const id = allowGuest && !s.userId ? s.id : requireActor(s);
    if (req.method !== 'GET')
      await new RiskRepository(sessions.repo.db).reserve(s, {
        action: 'profile_media_write',
        subjectHash: digest(id),
        accountScoped: !!s.userId,
        limit: 90,
        deviceLimit: 180,
        windowMs: 60000,
      });
    const data = await run(id, !s.userId, s.id);
    if (!res.writableEnded) res.end(JSON.stringify({ requestId, data }));
  } catch (error) {
    const status = {
      NOT_FOUND: 404,
      DENIED: 403,
      INVALID_INPUT: 400,
      RATE_LIMITED: 429,
      CONFLICT: 409,
      INSUFFICIENT_COINS: 409,
      PRICE_CHANGED: 409,
      ALREADY_OWNED: 409,
      IDEMPOTENCY_CONFLICT: 409,
    };
    const key = error instanceof Error ? error.message : '';
    const code = Object.hasOwn(status, key) ? (key as keyof typeof status) : 'UNAVAILABLE';
    res.statusCode = code === 'UNAVAILABLE' ? 503 : status[code];
    res.end(
      JSON.stringify(
        apiError.parse({
          requestId,
          error: {
            code,
            messageKey: [
              'INSUFFICIENT_COINS',
              'PRICE_CHANGED',
              'ALREADY_OWNED',
              'IDEMPOTENCY_CONFLICT',
            ].includes(code)
              ? 'economy.' + code
              : 'auth.' +
                (code === 'NOT_FOUND' ? 'DENIED' : code === 'CONFLICT' ? 'INVALID_INPUT' : code),
          },
        }),
      ),
    );
  }
}
