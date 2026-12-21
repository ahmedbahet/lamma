import { review, pending } from './approvals.repository';
import { staffApproval } from '@lamma/validation';
import { staffSections } from '@lamma/permissions';
import { staffQuery, staffCommand, staffRows } from '@lamma/validation';
import { sectionRows } from './sections.repository';
import { operationSections, execute, finishPayment } from './commands.repository';
import { privileged, navigation } from './guard.repository';
import { staffNavigation } from '@lamma/validation';
import { Controller, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { randomUUIDv7 } from 'node:crypto';
import { staffChallenge, staffLogin, staffOk, empty } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { validated, type Request, type Response } from '../profiles/private-http';
import { origin, begin, signIn, fingerprint } from './auth.repository';

const cookie = process.env.NODE_ENV === 'production' ? '__Host-staff' : 'lamma_staff';
function setCookie(res: Response, value: string) {
  res.setHeader(
    'Set-Cookie',
    cookie +
      '=' +
      value +
      '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
      (value ? 600 : 0) +
      (process.env.NODE_ENV === 'production' ? '; Secure' : ''),
  );
}
function sessionKey(req: Request) {
  const value = req.headers.cookie
    ?.split(/;\s*/)
    .find((pair) => pair.startsWith(cookie + '='))
    ?.slice(cookie.length + 1);
  if (!value || !/^[\w-]{43}$/.test(value)) throw Error('DENIED');
  return fingerprint(value);
}
const attempts = new Map<string, { until: number; count: number }>();
function limit(key: string, max: number) {
  const now = Date.now();
  if (attempts.size > 10000) for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  const current = attempts.get(key);
  if (!current || current.until <= now) {
    if (attempts.size > 20000) throw Error('RATE_LIMITED');
    attempts.set(key, { until: now + 60000, count: 1 });
  } else if (++current.count > max) throw Error('RATE_LIMITED');
}
async function respond(req: Request, res: Response, run: () => Promise<unknown>) {
  const requestId = randomUUIDv7();
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (req.headers.origin !== origin() || req.headers['x-staff-request'] !== '1')
      throw Error('DENIED');
    validated(empty, req.query);
    res.end(JSON.stringify({ requestId, data: await run() }));
  } catch (e) {
    const code =
      e instanceof Error && ['INVALID_INPUT', 'RATE_LIMITED', 'CONFLICT'].includes(e.message)
        ? e.message
        : 'DENIED';
    res.statusCode =
      code === 'INVALID_INPUT'
        ? 400
        : code === 'RATE_LIMITED'
          ? 429
          : code === 'CONFLICT'
            ? 409
            : 403;
    res.end(
      JSON.stringify({
        requestId,
        error: { code, messageKey: 'auth.' + (code === 'CONFLICT' ? 'INVALID_INPUT' : code) },
      }),
    );
  }
}
@Controller('admin')
class AdminController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Post('session')
  access(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      const hash = sessionKey(req);
      limit(hash, 120);
      validated(empty, req.body);
      return privileged(
        this.sessions.repo.db,
        hash,
        'session',
        'read',
        undefined,
        async (_, actor) => staffNavigation.parse(navigation(actor)),
      );
    });
  }
  @Post('section')
  section(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      const hash = sessionKey(req);
      limit('section:' + hash, 300);
      const q = validated(staffQuery, req.body);
      const section = staffSections.find((s) => s === q.section);
      if (!section) throw Error('DENIED');
      return privileged(this.sessions.repo.db, hash, section, 'read', q.id, async (tx, actor) =>
        staffRows.parse([
          ...(await sectionRows(tx, actor, section, q)),
          ...(['economy', 'staff'].includes(section) ? await pending(tx, actor, section) : []),
        ]),
      );
    });
  }
  @Post('command')
  command(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      const hash = sessionKey(req);
      limit('command:' + hash, 60);
      const c = validated(staffCommand, req.body);
      const db = this.sessions.repo.db;
      const userId = await privileged(
        db,
        hash,
        operationSections[c.op],
        c.op,
        'id' in c ? c.id : undefined,
        (tx, actor) => execute(tx, actor, c),
      );
      await finishPayment(db, c, userId);
      return staffOk.parse({ ok: true });
    });
  }
  @Post('approval')
  approval(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      const hash = sessionKey(req);
      limit('approval:' + hash, 20);
      const input = validated(staffApproval, req.body);
      return privileged(
        this.sessions.repo.db,
        hash,
        'session',
        input.proposal ? 'request.' + input.proposal.op : 'approve',
        input.id,
        async (tx, actor) => staffRows.parse(await review(tx, actor, input)),
      );
    });
  }
  @Post('challenge')
  challenge(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      validated(empty, req.body);
      limit('challenge:' + fingerprint(req.headers['user-agent'] || ''), 100);
      return staffChallenge.parse(await begin(this.sessions.repo.db));
    });
  }
  @Post('login')
  login(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      const { challenge, code, credential } = validated(staffLogin, req.body);
      limit('login:' + fingerprint(credential.id), 6);
      setCookie(res, await signIn(this.sessions.repo.db, challenge, code, credential));
      return staffOk.parse({ ok: true });
    });
  }
  @Post('logout')
  logout(@Req() req: Request, @Res() res: Response) {
    return respond(req, res, async () => {
      validated(empty, req.body);
      const hash = sessionKey(req);
      await this.sessions.repo.db.$transaction(async (tx) => {
        const { staffId } = await tx.staffSession.delete({ where: { hash } });
        await tx.auditLog.create({
          data: { actorId: staffId, resourceId: staffId, action: 'staff.logout' },
        });
      });
      setCookie(res, '');
      return staffOk.parse({ ok: true });
    });
  }
}
@Module({ imports: [AuthModule], controllers: [AdminController] })
export class AdminModule {}
