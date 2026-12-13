import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import { galleryView, type GalleryIntent } from '@lamma/validation';
import { actor, areFriends, readProfile } from '../profiles/profiles.repository';
import { access } from '../profiles/profiles.policy';
import { authorize } from './media.repository';
export async function gallery(db: Transaction, id: string, username?: string) {
  const a = await actor(db, id),
    p = await readProfile(db, id, username);
  if (!p) throw Error('NOT_FOUND');
  const friends = await areFriends(db, id, p.userId);
  if (!access(a, p, undefined, friends)) throw Error('NOT_FOUND');
  const ownerId = p.userId;
  const rows = await db.userPhoto.findMany({
    where: { ownerId, asset: { state: 'READY' } },
    orderBy: { slot: 'asc' },
  });
  return galleryView.parse(
    rows
      .filter(
        (r) =>
          access(a, p, r.slot === 0 ? 'avatar' : 'gallery', friends) &&
          allows(a, 'media', { ownerId, blocked: false, audience: r.audience, friends }),
      )
      .map(({ assetId, slot, caption, audience }) => ({
        assetId,
        slot,
        caption,
        ...(ownerId === id ? { audience } : {}),
      })),
  );
}
export async function manage(db: Transaction, ownerId: string, input: GalleryIntent) {
  await db.$queryRaw`SELECT 1 FROM users WHERE id=${ownerId}::uuid FOR UPDATE`;
  await authorize(db, ownerId);
  if (!allows(await actor(db, ownerId), 'edit', { ownerId, blocked: false })) throw Error('DENIED');
  const rows = await db.userPhoto.findMany({ where: { ownerId } });
  if (input.action === 'order') {
    const items = rows.filter((r) => r.slot !== 0);
    if (input.ids.length !== items.length || items.some((r) => !input.ids.includes(r.assetId)))
      throw Error('CONFLICT');
    if (items.length) {
      await db.userPhoto.deleteMany({ where: { ownerId, slot: { gt: 0 } } });
      await db.userPhoto.createMany({
        data: items.map((r) => ({ ...r, slot: input.ids.indexOf(r.assetId) + 1 })),
      });
    }
  } else {
    const { assetId } = input;
    const current = rows.find(
      (r) => r.assetId === (input.action === 'replace' ? input.previous : assetId),
    );
    if (input.action === 'delete' || input.action === 'replace') {
      if (!current) throw Error('NOT_FOUND');
      await db.userPhoto.delete({ where: { assetId: current.assetId } });
      await db.mediaAsset.update({
        where: { id: current.assetId, ownerId },
        data: { state: 'DELETED', purgedAt: null },
      });
    }
    if (input.action === 'edit') {
      if (!current) throw Error('NOT_FOUND');
      await db.userPhoto.update({
        where: { assetId, ownerId },
        data: { caption: input.caption, audience: input.audience },
      });
    }
    if (input.action === 'add' || input.action === 'replace') {
      if (input.action === 'add' && current) return gallery(db, ownerId);
      const ready = await db.mediaAsset.findFirst({
        where: {
          id: assetId,
          ownerId,
          state: 'READY',
          photo: null,
          chatOnly: false,
          storyOnly: false,
        },
      });
      if (!ready) throw Error('NOT_FOUND');
      const slot =
        input.action === 'replace'
          ? current?.slot
          : input.primary
            ? 0
            : Array.from({ length: 10 }, (_, i) => i + 1).find(
                (n) => !rows.some((r) => r.slot === n),
              );
      if (slot === undefined || (input.action === 'add' && rows.some((r) => r.slot === slot)))
        throw Error('CONFLICT');
      await db.userPhoto.create({
        data: { ownerId, assetId, slot, caption: input.caption, audience: input.audience },
      });
    }
  }
  return gallery(db, ownerId);
}
