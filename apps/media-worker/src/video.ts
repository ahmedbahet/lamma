import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { mediaLimits } from '@lamma/config/media-limits';

const run = promisify(execFile);
const options = { timeout: 90000, maxBuffer: 64 * 1024, windowsHide: true };

export async function videoVariants(
  bytes: Buffer,
  format: string,
  trim?: { startMs: number; durationMs: number },
) {
  const maxBytes = trim ? mediaLimits.storyVideo : mediaLimits.video;
  const work = await mkdtemp(join(tmpdir(), 'lamma-video-'));
  try {
    const source = join(work, 'upload');
    const video = join(work, 'video.mp4');
    const poster = join(work, 'poster.webp');
    await writeFile(source, bytes);
    const input = ['-protocol_whitelist', 'file', '-f', format === 'webm' ? 'matroska' : 'mov'];
    await run(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-threads',
        '1',
        ...input,
        '-i',
        source,
        ...(trim ? ['-ss', String(trim.startMs / 1000), '-t', String(trim.durationMs / 1000)] : []),
        '-map',
        '0:V:0',
        '-map',
        '0:a:0?',
        '-map_metadata',
        '-1',
        '-map_chapters',
        '-1',
        '-filter_threads',
        '1',
        '-vf',
        "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v',
        'libx264',
        '-threads',
        '1',
        '-preset',
        'veryfast',
        '-crf',
        '25',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
        '-fs',
        String(maxBytes),
        video,
      ],
      options,
    );
    const { size } = await stat(video);
    if (!size || size >= maxBytes) throw Error('INVALID_INPUT');
    await run(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-threads',
        '1',
        '-protocol_whitelist',
        'file',
        '-i',
        video,
        '-frames:v',
        '1',
        '-vf',
        'scale=480:-2',
        '-c:v',
        'libwebp',
        poster,
      ],
      options,
    );
    return { 'video.mp4': await readFile(video), 'poster.webp': await readFile(poster) };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
