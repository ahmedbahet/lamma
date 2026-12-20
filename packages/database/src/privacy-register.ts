import type { Transaction } from './index';

// No profile, contacts, media, credentials or message content cross the backup boundary.
export async function registerDeletion(tx: Transaction, id: string) {
  if (process.env.NODE_ENV === 'production') throw Error('DENIED');
  const recorded = await tx.$executeRaw`
    INSERT INTO privacy_guard.deletions AS d
      (request_id, user_id, requested_at, erase_at, expedited_by, erased_at)
    SELECT id, user_id, requested_at, erase_at, expedited_by, erased_at
      FROM public.account_deletion_requests WHERE id = ${id}::uuid
    ON CONFLICT (request_id) DO UPDATE
      SET erase_at = EXCLUDED.erase_at, expedited_by = EXCLUDED.expedited_by, erased_at = EXCLUDED.erased_at
      WHERE d.user_id = EXCLUDED.user_id AND d.requested_at = EXCLUDED.requested_at
        AND d.erase_at >= EXCLUDED.erase_at AND d.erased_at IS NULL
  `;
  const advanced = await tx.$executeRaw`
    WITH next_revision AS (
      UPDATE privacy_guard.control SET revision = revision + 1 WHERE seal IS NULL RETURNING lineage, revision
    )
    UPDATE public.privacy_snapshot_marker m SET revision = n.revision FROM next_revision n
    WHERE m.lineage = n.lineage
  `;
  if (recorded !== 1 || advanced !== 1) throw Error('PRIVACY_REGISTER_UNAVAILABLE');
}
