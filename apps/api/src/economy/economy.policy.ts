import type { Transaction } from '@lamma/database';
import { mayUseFeature } from '@lamma/permissions';

export async function economyAccess(tx: Transaction, userId: string, feature: string) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { state: true, restrictedFeatures: true },
  });
  if (!user || !mayUseFeature(user, feature)) throw Error('DENIED');
}
