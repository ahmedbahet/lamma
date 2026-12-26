import { expect, it, vi } from 'vitest';
import type { Room, Track } from 'livekit-client';
import { audioSampler, monitorRoomAudio } from './room-audio';

function receiver() {
  const stats = {
    id: 'private-stream',
    type: 'inbound-rtp',
    kind: 'audio',
    timestamp: 1,
    packetsReceived: 100,
    packetsLost: 2,
    jitter: 0.02,
  };
  const getRTCStatsReport = vi.fn(async () => new Map([[stats.id, { ...stats }]]));
  return { stats, track: { getRTCStatsReport } as unknown as Track, getRTCStatsReport };
}

it('uses interval packet totals and the highest sampled inbound audio jitter, without identifiers', async () => {
  const a = receiver(),
    b = receiver(),
    sample = audioSampler();
  const tracks = [a.track, b.track];
  expect(await sample(tracks)).toBeUndefined();
  Object.assign(a.stats, { timestamp: 30001, packetsReceived: 190, packetsLost: 12 });
  Object.assign(b.stats, { timestamp: 30001, packetsReceived: 400, jitter: 0.035 });
  expect(await sample(tracks)).toEqual({ peakJitterMs: 35, lossBps: 250 });
  expect(await sample(tracks)).toBeUndefined();
});

it('skips missing, stale, reset, replaced, invalid and non-audio stats and caps track reads', async () => {
  const sample = audioSampler();
  const sources = Array.from({ length: 13 }, receiver);
  const tracks = sources.map((s) => s.track);
  await sample(tracks);
  expect(sources[12]!.getRTCStatsReport).not.toHaveBeenCalled();
  const a = sources[0]!;
  for (const update of [
    { packetsReceived: 3 },
    { id: 'new-stream', packetsReceived: 10 },
    { timestamp: 130000, packetsReceived: 20 },
    { jitter: NaN },
    { jitter: 0.01, kind: 'video' },
  ]) {
    a.stats.timestamp += 1000;
    Object.assign(a.stats, update);
    expect(await sample([a.track])).toBeUndefined();
  }
  a.getRTCStatsReport.mockRejectedValueOnce(new Error('unavailable'));
  expect(await sample([a.track])).toBeUndefined();
});

it('reports at most once per interval, tolerates failures and stops on cleanup', async () => {
  vi.useFakeTimers();
  const { track, stats, getRTCStatsReport } = receiver();
  const peer = { audioTrackPublications: new Map([['audio', { track }]]) };
  const room = { remoteParticipants: new Map([['private-peer', peer]]) } as unknown as Room;
  const send = vi.fn().mockRejectedValue(new Error('unavailable'));
  const stop = monitorRoomAudio(room, send);
  try {
    await vi.advanceTimersByTimeAsync(0);
    stats.timestamp += 30000;
    stats.packetsReceived += 10;
    await vi.advanceTimersByTimeAsync(30000);
    expect(send).toHaveBeenCalledExactlyOnceWith({ peakJitterMs: 20, lossBps: 0 });
    stop();
    await vi.advanceTimersByTimeAsync(60000);
    expect(getRTCStatsReport).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    vi.useRealTimers();
  }
});
