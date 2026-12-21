import { staffSections, staffScope, staffRoles, type StaffSection } from '@lamma/permissions';
import type { database, Transaction } from '@lamma/database';
export type Actor = { id: string; role: string };
export async function privileged<T>(
  db: ReturnType<typeof database>,
  hash: string,
  section: StaffSection | 'session',
  operation: string,
  resource: string | undefined,
  run: (tx: Transaction, actor: Actor) => Promise<T>,
) {
  return db.$transaction(async (tx) => {
    const [actor] = await tx.$queryRaw<
      Actor[]
    >`SELECT a.id,a.role FROM staff_accounts a JOIN staff_sessions s ON s.staff_id=a.id WHERE s.hash=${hash} AND s.expires_at>clock_timestamp() AND a.enabled FOR SHARE OF a,s`;
    if (!actor || !staffRoles.some((role) => role === actor.role)) throw Error('DENIED');
    if (section !== 'session' && !staffScope(actor.role, section)) throw Error('DENIED');
    const result = await run(tx, actor);
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        resourceId: resource ?? actor.id,
        action: 'staff.' + section + '.' + operation,
      },
    });
    return result;
  });
}
export function navigation(actor: Actor) {
  return {
    role: actor.role,
    sections: staffSections.filter((section) => staffScope(actor.role, section)),
  };
}
