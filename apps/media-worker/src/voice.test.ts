import { expect, it } from 'vitest';
import { voiceWaveform, voiceVariants } from './voice';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';

it('bounds decoded voice samples and summarizes their peaks', () => {
  const pcm = Buffer.alloc(128);
  pcm.writeInt16LE(-32768, 0);
  pcm.writeInt16LE(8192, 4);
  expect(voiceWaveform(pcm)).toEqual([100, 25, ...Array<number>(30).fill(0)]);
  expect(() => voiceWaveform(Buffer.alloc(180 * 16000 * 2 + 2))).toThrow('INVALID_INPUT');
  expect(() => voiceWaveform(pcm.subarray(0, 5))).toThrow('INVALID_INPUT');
});

it.runIf(process.env.CI === 'true')(
  'produces normalized AAC from synthetic Opus',
  async () => {
    const fixture = await promisify(execFile)(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=0.5',
        '-c:a',
        'libopus',
        '-f',
        'webm',
        'pipe:1',
      ],
      { encoding: 'buffer', timeout: 5000 },
    );
    const { output, waveform } = await voiceVariants(fixture.stdout, 'webm');
    expect(output['voice.m4a'].toString('ascii', 4, 8)).toBe('ftyp');
    expect(waveform).toHaveLength(32);
    expect(Math.max(...waveform)).toBeGreaterThan(0);
  },
  15000,
);
