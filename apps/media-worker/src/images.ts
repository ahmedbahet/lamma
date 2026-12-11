import sharp from 'sharp';
import { sniff } from '@lamma/config/storage';
sharp.cache(false);
sharp.concurrency(1);
export async function variants(input: Buffer) {
  const format = sniff(input);
  if (
    !format ||
    input.length > 15728640 ||
    input.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ||
    input.includes('MZ\x90\x00', 'latin1')
  )
    throw Error('INVALID_INPUT');
  const source = sharp(input, { failOn: 'warning', limitInputPixels: 32000000 });
  const meta = await source.metadata();
  if (
    meta.format !== (format === 'heic' ? 'heif' : format) ||
    !meta.width ||
    !meta.height ||
    meta.width > 12000 ||
    meta.height > 12000 ||
    (meta.pages ?? 1) !== 1
  )
    throw Error('INVALID_INPUT');
  const render = (size: number, crop = false) =>
    source
      .clone()
      .rotate()
      .resize(size, size, { fit: crop ? 'cover' : 'inside', withoutEnlargement: !crop })
      .webp({ quality: 82 })
      .timeout({ seconds: 10 })
      .toBuffer();
  return {
    'profile.webp': await render(512, true),
    'display.webp': await render(1600),
    'thumbnail.webp': await render(256),
  };
}
