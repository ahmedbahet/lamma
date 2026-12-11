import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  Inject,
  Sse,
  Header,
  HttpCode,
  ForbiddenException,
} from '@nestjs/common';
import { randomUUIDv7 } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { timer, exhaustMap, filter, take, timeout } from 'rxjs';
import { events, verificationUpdated } from '@lamma/event-contracts';
import {
  operations,
  isRead,
  apiError,
  authResponses,
  success,
  type Operation,
} from '@lamma/validation';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { WhatsAppCloudAdapter } from '@lamma/auth-gateway';

type Request = IncomingMessage & { path: string; body: unknown; query: unknown; rawBody?: Buffer };
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) readonly auth: AuthService,
    @Inject(SessionService) readonly sessions: SessionService,
  ) {}
  @Get(operations.filter(isRead))
  get(@Req() req: Request, @Res() res: ServerResponse) {
    return this.handle(req, res, req.query);
  }
  @Post(operations.filter((k) => !isRead(k)))
  @HttpCode(200)
  post(@Req() req: Request, @Res() res: ServerResponse) {
    return this.handle(req, res, req.body);
  }
  async handle(req: Request, res: ServerResponse, raw: unknown) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/json');
    const requestId = randomUUIDv7();
    try {
      const key = req.path.split('/auth/')[1] as Operation;
      let data;
      if (key === 'bootstrap') {
        this.auth.pipe.transform(raw, key);
        data = { ...(await this.sessions.bootstrap(req, res)), mock: !!this.auth.mock };
      } else {
        const session = await this.sessions.authenticate(req);
        data = await this.auth.run(key, raw, session, (token) => this.sessions.cookie(res, token));
      }
      res.end(JSON.stringify(success(authResponses[key]).parse({ requestId, data })));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const code = [
        'AUTH_FAILED',
        'DENIED',
        'VERIFICATION_FAILED',
        'INVALID_INPUT',
        'UNAVAILABLE',
        'RATE_LIMITED',
        'WEAK_PASSWORD',
        'USERNAME_UNAVAILABLE',
      ].includes(message)
        ? message
        : 'AUTH_FAILED';
      res.statusCode =
        code === 'DENIED'
          ? 403
          : code === 'RATE_LIMITED'
            ? 429
            : code === 'UNAVAILABLE'
              ? 503
              : 400;
      res.end(
        JSON.stringify(apiError.parse({ requestId, error: { code, messageKey: 'auth.' + code } })),
      );
    }
  }
  @Sse('verification/events')
  @Header('Cache-Control', 'private, no-store')
  async stream(@Req() req: Request) {
    const session = await this.sessions.authenticate(req).catch(() => {
      throw new ForbiddenException();
    });
    const { id, purpose } = this.auth.pipe.transform(req.query, 'verification/status');
    await this.auth.risk.reserve('stream', session).catch(() => {
      throw new ForbiddenException();
    });
    const correlationId = randomUUIDv7();
    return timer(0, 1500).pipe(
      exhaustMap(() => this.auth.repo.status(session.id, id, purpose)),
      filter((row) => !row || !!row.verifiedAt),
      take(1),
      exhaustMap(async (row) => ({
        data: verificationUpdated.parse({
          eventId: randomUUIDv7(),
          eventType: events.verificationUpdated,
          schemaVersion: 1,
          occurredAt: new Date().toISOString(),
          correlationId,
          aggregateId: id,
          payload: { status: row ? 'verified' : 'expired' },
        }),
      })),
      timeout(310000),
    );
  }
}
@Controller('webhooks/whatsapp')
export class WebhookController {
  constructor(@Inject(AuthService) readonly auth: AuthService) {}
  @Post()
  @HttpCode(200)
  async receive(@Req() req: Request) {
    const c = this.auth.config,
      signature = req.headers['x-hub-signature-256'];
    if (c.VERIFICATION_PROVIDER !== 'whatsapp' || !req.rawBody || typeof signature !== 'string')
      throw new ForbiddenException();
    const adapter = new WhatsAppCloudAdapter(c.WHATSAPP_APP_SECRET!, c.WHATSAPP_PHONE_NUMBER_ID!);
    try {
      await adapter.receive({ raw: req.rawBody, signature }, this.auth.challenges.accept);
    } catch {
      throw new ForbiddenException();
    }
    return { data: { ok: true }, requestId: randomUUIDv7() };
  }
}
