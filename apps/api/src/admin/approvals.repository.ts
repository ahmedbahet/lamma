import { mayManage } from '@lamma/permissions';
import { proposed, type Approval, type StaffRows } from '@lamma/validation';
import type { Transaction } from '@lamma/database';
import { postWalletMovement } from '../economy/wallet.repository';
import type { Actor } from './guard.repository';
type Pending = { id: string; requester: string; payload: unknown };
function allowed(role: string, op: string) {
  return mayManage(role, op === 'adjust' ? 'economy' : 'staff');
}
export async function pending(tx: Transaction, actor: Actor, section: string): Promise<StaffRows> {
  if (!mayManage(actor.role, section)) return [];
  const list = await tx.$queryRaw<
    Pending[]
  >`SELECT id, requester, payload FROM staff_approvals WHERE approver IS NULL AND created_at>now()-interval '1 day' AND (operation='adjust')=${section === 'economy'} ORDER BY created_at LIMIT 25`;
  return list
    .filter((p) => p.requester !== actor.id)
    .map((p) => ({
      key: 'review',
      id: p.id,
      value: proposed.parse(p.payload).op,
      detail: JSON.stringify(p.payload),
    }));
}
export async function review(
  tx: Transaction,
  actor: Actor,
  { id, proposal }: Approval,
): Promise<StaffRows> {
  if (proposal) {
    if (
      !allowed(actor.role, proposal.op) ||
      (proposal.op === 'role' && actor.id === proposal.target)
    )
      throw Error('DENIED');
    await tx.$executeRaw`INSERT INTO staff_approvals(id,requester,operation,payload) VALUES (${id}::uuid,${actor.id}::uuid,${proposal.op},${JSON.stringify(proposal)}::jsonb)`;
    return [];
  }
  const [row] = await tx.$queryRaw<
    (Pending & { role: string })[]
  >`SELECT p.id,p.requester,p.payload,a.role FROM staff_approvals p JOIN staff_accounts a ON p.requester=a.id WHERE p.id=${id}::uuid AND p.approver IS NULL AND p.created_at>now()-interval '1 day' AND a.enabled FOR UPDATE OF p FOR SHARE OF a`;
  if (!row || row.requester === actor.id) throw Error('DENIED');
  const c = proposed.parse(row.payload);
  if (!allowed(actor.role, c.op) || !allowed(row.role, c.op)) throw Error('DENIED');
  await tx.$executeRaw`UPDATE staff_approvals SET approver=${actor.id}::uuid,approved_at=now() WHERE id=${id}::uuid`;
  if (c.op === 'role') {
    if ([actor.id, row.requester].includes(c.target)) throw Error('DENIED');
    await tx.staffAccount.update({ where: { id: c.target }, data: { role: c.role } });
    await tx.staffSession.deleteMany({ where: { staffId: c.target } });
    await tx.$executeRaw`DELETE FROM staff_assignments WHERE staff_id=${c.target}::uuid`;
  } else if (c.op === 'adjust') {
    const user = await tx.user.findFirstOrThrow({
      where: { id: c.target, state: 'ACTIVE' },
      select: { id: true },
    });
    await postWalletMovement(tx, user.id, {
      currency: 'EARNED_COINS',
      reason: 'CORRECTION',
      amount: c.amount,
      sourceEventId: id,
      idempotencyKey: 'staff:' + id,
    });
  } else {
    const users = await tx.user.groupBy({ by: ['state'], _count: { _all: true } });
    return users.map((u) => ({ key: 'users', value: u._count._all, detail: u.state }));
  }
  return [];
}
