import sharp from 'sharp';
import { it, expect } from 'vitest';
import { variants } from './images';
it('removes EXIF and GPS from all WebP variants and limits dimensions', async () => {
  const input = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: 'red' },
  })
    .withExif({
      IFD0: { Make: 'test-device' },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '30/1 1/1 0/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '31/1 1/1 0/1',
      },
    })
    .jpeg()
    .toBuffer();
  expect((await sharp(input).metadata()).exif).toBeDefined();
  const output = await variants(input);
  for (const [name, data] of Object.entries(output)) {
    const m = await sharp(data).metadata();
    expect(m.exif).toBeUndefined();
    expect(m.format).toBe('webp');
    expect([m.width, m.height]).toEqual(
      name === 'profile.webp' ? [512, 512] : name === 'display.webp' ? [1600, 800] : [256, 128],
    );
  }
  await expect(variants(input.subarray(0, 30))).rejects.toThrow();
  await expect(
    variants(Buffer.concat([input, Buffer.from('EICAR-STANDARD-ANTIVIRUS-TEST-FILE')])),
  ).rejects.toThrow();
});
