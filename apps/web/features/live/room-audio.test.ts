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

it('uses only fresh selected-pair RTT deltas and skips estimates after ICE changes or resets', async () => {
  const { stats } = receiver();
  const transport = { type: 'transport', selectedCandidatePairId: 'pair' };
  const pair = {
    type: 'candidate-pair',
    state: 'succeeded',
    totalRoundTripTime: 0.5,
    responsesReceived: 5,
  };
  const track = {
    getRTCStatsReport: async () =>
      new Map<string, unknown>([
        ['audio', { ...stats, transportId: 'transport' }],
        ['transport', transport],
        [transport.selectedCandidatePairId, pair],
      ]),
  } as unknown as Track;
  const sample = audioSampler();
  expect(await sample([track])).toBeUndefined();
  async function next(total: number, responses: number) {
    stats.timestamp += 30000;
    stats.packetsReceived += 99;
    stats.packetsLost++;
    Object.assign(pair, { totalRoundTripTime: total, responsesReceived: responses });
    return sample([track]);
  }
  const audio = { peakJitterMs: 20, lossBps: 100 };
  expect(await next(0.6, 7)).toEqual({ ...audio, rttMs: 50 });
  expect(await next(0.6, 7)).toEqual(audio);
  transport.selectedCandidatePairId = 'changed';
  expect(await next(0.9, 9)).toEqual(audio);
  expect(await next(0.1, 1)).toEqual(audio);
  expect(await next(500, 2)).toEqual(audio);
  expect(await next(NaN, 3)).toEqual(audio);
});

it('reports visible participant changes without inventing audio samples in silent rooms', async () => {
  vi.useFakeTimers();
  const peers = new Map();
  const room = { state: 'connected', remoteParticipants: peers };
  const send = vi.fn().mockResolvedValue(undefined);
  const stop = monitorRoomAudio(room as unknown as Room, send);
  try {
    await vi.advanceTimersByTimeAsync(30000);
    peers.set('private-peer', { audioTrackPublications: new Map() });
    await vi.advanceTimersByTimeAsync(30000);
    peers.clear();
    await vi.advanceTimersByTimeAsync(30000);
    room.state = 'disconnected';
    await vi.advanceTimersByTimeAsync(30000);
    expect(send.mock.calls).toEqual([
      [{ participants: 1 }],
      [{ participants: 2 }],
      [{ participants: 1 }],
    ]);
  } finally {
    stop();
    vi.useRealTimers();
  }
});

it('reports at most once per interval, tolerates failures and stops on cleanup', async () => {
  vi.useFakeTimers();
  const { track, stats, getRTCStatsReport } = receiver();
  const peer = { audioTrackPublications: new Map([['audio', { track }]]) };
  const room = {
    state: 'connected',
    remoteParticipants: new Map([['private-peer', peer]]),
  } as unknown as Room;
  const send = vi.fn().mockRejectedValue(new Error('unavailable'));
  const stop = monitorRoomAudio(room, send);
  try {
    await vi.advanceTimersByTimeAsync(0);
    stats.timestamp += 30000;
    stats.packetsReceived += 10;
    await vi.advanceTimersByTimeAsync(30000);
    expect(send).toHaveBeenCalledExactlyOnceWith({ peakJitterMs: 20, lossBps: 0, participants: 2 });
    stop();
    await vi.advanceTimersByTimeAsync(60000);
    expect(getRTCStatsReport).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    vi.useRealTimers();
  }
});
