import { expect, it } from 'vitest';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { renderCard } from './card';
it('preserves the reviewed Arabic lettering and layout on the server PNG', async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const actual = await renderCard('ar-EG', root);
  const reference = await sharp(root + 'features/games/card-ar.snapshot.png')
    .removeAlpha()
    .raw()
    .toBuffer();
  const image = await sharp(actual).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(image.info).toMatchObject({ width: 1200, height: 630 });
  let difference = 0;
  for (let i = 0; i < reference.length; i++) difference += Math.abs(reference[i]! - image.data[i]!);
  expect(difference / reference.length).toBeLessThan(0.5);
});
