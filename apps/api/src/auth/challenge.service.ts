import { channel } from 'node:diagnostics_channel';
import { createHash, randomBytes } from 'node:crypto';
import type { Incoming } from '@lamma/auth-gateway';
import { ChallengeRepository } from './challenge.repository';
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export class ChallengeService {
  constructor(readonly repository: ChallengeRepository) {}
  async start(sessionId: string, purpose: Incoming['purpose'], phone: string) {
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw Error('INVALID_INPUT');
    const code = 'LM-' + randomBytes(16).toString('base64url');
    const row = await this.repository.issue(sessionId, purpose, phone, digest(code));
    return { ...row, code };
  }
  accept = async (message: Incoming) => {
    const accepted = await this.repository.receive(message, digest(message.code));
    channel('lamma.business').publish(accepted ? 'verification_accepted' : 'verification_rejected');
    return accepted;
  };
}
