import { ownsResource } from '@lamma/permissions';
import type { Session } from '@lamma/database';
export function requireActor(session: Session) {
  if (!session.userId) throw Error('DENIED');
  return session.userId;
}
export function requireOwner(actor: string, owner: string | null) {
  if (!ownsResource(actor, owner)) throw Error('DENIED');
}
