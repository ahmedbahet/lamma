import { createHmac } from 'node:crypto';
import type { Session } from '@lamma/database';
import type { Operation } from '@lamma/validation';
import type { AuthService } from './auth.service';
import { RiskRepository } from './risk.repository';

export class RiskService {
  constructor(readonly repo: RiskRepository) {}
  reserve(key: Operation | 'stream', s: Session, phone?: string) {
    const starts = key === 'verification/start' || key === 'recovery/start';
    const polling = key === 'verification/status';
    const password = key === 'login';
    const action = starts ? 'verification_start' : password ? 'password_failure' : key;
    const subject = starts || password ? phone! : polling ? s.id : (s.userId ?? s.id);
    const subjectHash = createHmac('sha256', process.env.SESSION_SECRET!)
      .update(subject)
      .digest('hex');
    const limit = starts
      ? 3
      : password
        ? 5
        : polling
          ? 1
          : key === 'stream'
            ? 5
            : key === 'sessions'
              ? 60
              : 15;
    const windowMs = polling ? 2000 : starts || password ? 900000 : 60000;
    return this.repo.reserve(s, {
      action,
      subjectHash,
      accountScoped: !!s.userId && subject === s.userId,
      limit,
      windowMs,
      deviceLimit: starts ? 9 : password ? 15 : limit * 3,
    });
  }
}
export function RateLimit() {
  return (
    _target: object,
    _name: string,
    descriptor: TypedPropertyDescriptor<AuthService['run']>,
  ) => {
    const execute = descriptor.value!;
    descriptor.value = async function (this: AuthService, ...args: Parameters<AuthService['run']>) {
      const [key, raw, s] = args;
      const input = this.pipe.transform(raw, key);
      const reservation = await this.risk.reserve(
        key,
        s,
        'phone' in input ? input.phone : undefined,
      );
      const result = await execute.apply(this, args);
      if (key === 'login') await this.risk.repo.success(reservation.id);
      return result;
    };
  };
}
