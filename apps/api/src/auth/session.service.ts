import { createHmac, randomBytes } from 'node:crypto';
import { acceptsWebOrigin, environment } from '@lamma/config';
import { digest } from './challenge.service';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AuthRepository } from './auth.repository';
export class SessionService {
  readonly config = environment('api');
  readonly secret = process.env.SESSION_SECRET;
  constructor(readonly repo: AuthRepository) {
    if (!this.secret || this.secret.length < 32) throw Error('SESSION_SECRET required');
  }
  csrf(token: string) {
    return createHmac('sha256', this.secret!)
      .update('csrf:' + token)
      .digest('base64url');
  }
  private get secureCookie() {
    return this.config.NODE_ENV === 'production' || this.config.WEB_URL.startsWith('https:')
      ? '; Secure'
      : '';
  }
  cookie(res: ServerResponse, token: string) {
    res.appendHeader(
      'Set-Cookie',
      'lamma=' +
        token +
        '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' +
        (token ? 2592000 : 0) +
        this.secureCookie,
    );
  }
  token(req: IncomingMessage) {
    return /(?:^|;\s*)lamma=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1] ?? '';
  }
  async bootstrap(req: IncomingMessage, res: ServerResponse) {
    const token = this.token(req);
    const existing = token && (await this.repo.active(token));
    if (existing) return { csrf: this.csrf(token), authenticated: !!existing.userId };
    const known = /(?:^|;\s*)lamma_device=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    const device = known ?? randomBytes(32).toString('base64url');
    const created = await this.repo.create(this.repo.db, digest(device));
    this.cookie(res, created.token);
    if (!known)
      res.appendHeader(
        'Set-Cookie',
        'lamma_device=' +
          device +
          '; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000' +
          this.secureCookie,
      );
    return { csrf: this.csrf(created.token), authenticated: false };
  }
  async authenticate(req: IncomingMessage) {
    const token = this.token(req);
    if (!token) throw Error('DENIED');
    if (req.method !== 'GET') {
      if (
        !acceptsWebOrigin(this.config, req.headers.origin) ||
        req.headers['x-csrf-token'] !== this.csrf(token)
      )
        throw Error('DENIED');
    }
    const session = await this.repo.active(token);
    if (!session) throw Error('DENIED');
    return session;
  }
}
