import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { mediaLimits } from '@lamma/config/media-limits';

const run = promisify(execFile);
const sampleRate = 16000;
const options = { timeout: 30000, maxBuffer: 64 * 1024, windowsHide: true };
const inputFlags = [
  '-nostdin',
  '-v',
  'error',
  '-xerror',
  '-threads',
  '1',
  '-protocol_whitelist',
  'file',
];

export function voiceWaveform(pcm: Buffer) {
  const samples = pcm.length / 2;
  if (!Number.isInteger(samples) || samples < 32 || samples > mediaLimits.voiceSeconds * sampleRate)
    throw Error('INVALID_INPUT');
  return Array.from({ length: 32 }, (_, bin) => {
    const start = Math.floor((bin * samples) / 32);
    const end = Math.floor(((bin + 1) * samples) / 32);
    let peak = 0;
    for (let sample = start; sample < end; sample++)
      peak = Math.max(peak, Math.abs(pcm.readInt16LE(sample * 2)));
    return Math.round((100 * peak) / 32768);
  });
}

export async function voiceVariants(bytes: Buffer, format: string) {
  const work = await mkdtemp(join(tmpdir(), 'lamma-voice-'));
  try {
    const source = join(work, 'upload');
    const pcm = join(work, 'samples.pcm');
    const voice = join(work, 'voice.m4a');
    await writeFile(source, bytes);
    const container = format === 'mp4' ? 'mov' : format === 'webm' ? 'matroska' : format;
    await run(
      'ffmpeg',
      [
        ...inputFlags,
        '-f',
        container,
        '-i',
        source,
        '-map',
        '0:a:0',
        '-af',
        'loudnorm=I=-18:TP=-2:LRA=9',
        '-ac',
        '1',
        '-ar',
        String(sampleRate),
        '-t',
        String(mediaLimits.voiceSeconds + 1),
        '-f',
        's16le',
        pcm,
      ],
      options,
    );
    const waveform = voiceWaveform(await readFile(pcm));
    await run(
      'ffmpeg',
      [
        ...inputFlags,
        '-f',
        's16le',
        '-ar',
        String(sampleRate),
        '-ac',
        '1',
        '-i',
        pcm,
        '-map_metadata',
        '-1',
        '-map_chapters',
        '-1',
        '-c:a',
        'aac',
        '-b:a',
        '48k',
        '-movflags',
        '+faststart',
        voice,
      ],
      options,
    );
    return { output: { 'voice.m4a': await readFile(voice) }, waveform };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
