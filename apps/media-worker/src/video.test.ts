import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { it, expect } from 'vitest';
import { videoVariants } from './video';

const run = promisify(execFile);

it.runIf(process.env.CI === 'true')(
  'transcodes a synthetic video and extracts a WebP poster',
  async () => {
    const fixture = await run(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=96x64:d=0.5',
        '-c:v',
        'libvpx',
        '-threads',
        '1',
        '-f',
        'webm',
        'pipe:1',
      ],
      { encoding: 'buffer', timeout: 5000 },
    );
    const output = await videoVariants(fixture.stdout, 'webm');
    expect(output['video.mp4'].toString('ascii', 4, 8)).toBe('ftyp');
    expect(output['poster.webp'].toString('ascii', 8, 12)).toBe('WEBP');

    const trimmed = (
      await videoVariants(fixture.stdout, 'webm', {
        startMs: 120,
        durationMs: 250,
      })
    )['video.mp4'];
    const header = trimmed.indexOf('mvhd');
    expect(header).toBeGreaterThan(0);
    expect(trimmed[header + 4]).toBe(0);
    const timescale = trimmed.readUInt32BE(header + 16);
    const seconds = trimmed.readUInt32BE(header + 20) / timescale;
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThan(0.32);
  },
  15000,
);
