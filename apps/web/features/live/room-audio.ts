import type { Room, Track } from 'livekit-client';

type Counters = { id: string; timestamp: number; received: number; lost: number };
type Sample = { peakJitterMs: number; lossBps: number };

// Only compare consecutive reports for the same inbound stream. Keep identifiers local.
export function audioSampler() {
  let previous = new Map<Track, Counters>();
  return async (tracks: Track[]): Promise<Sample | undefined> => {
    const next = new Map<Track, Counters>();
    let received = 0;
    let lost = 0;
    let peakJitterMs = 0;
    await Promise.all(
      tracks.slice(0, 12).map(async (track) => {
        const report = await track.getRTCStatsReport().catch(() => undefined);
        report?.forEach((stat) => {
          if (stat.type !== 'inbound-rtp' || stat.kind !== 'audio' || next.has(track)) return;
          const { id, timestamp, packetsReceived, packetsLost, jitter } = stat;
          if (
            typeof id !== 'string' ||
            !Number.isFinite(timestamp) ||
            !Number.isSafeInteger(packetsReceived) ||
            packetsReceived < 0 ||
            !Number.isSafeInteger(packetsLost) ||
            packetsLost < 0 ||
            !Number.isFinite(jitter) ||
            jitter < 0 ||
            jitter > 10
          )
            return;
          const before = previous.get(track);
          next.set(track, { id, timestamp, received: packetsReceived, lost: packetsLost });
          if (
            !before ||
            before.id !== id ||
            timestamp <= before.timestamp ||
            timestamp - before.timestamp > 60000
          )
            return;
          const delivered = packetsReceived - before.received;
          const missing = packetsLost - before.lost;
          if (
            delivered < 0 ||
            missing < 0 ||
            delivered + missing === 0 ||
            delivered + missing > 100000
          )
            return;
          received += delivered;
          lost += missing;
          peakJitterMs = Math.max(peakJitterMs, Math.round(jitter * 1000));
        });
      }),
    );
    previous = next;
    if (received + lost === 0) return;
    return { peakJitterMs, lossBps: Math.round((10000 * lost) / (received + lost)) };
  };
}

export function monitorRoomAudio(room: Room, send: (sample: Sample) => Promise<unknown>) {
  const sample = audioSampler();
  let closed = false;
  let busy = false;
  async function tick() {
    if (busy || closed) return;
    busy = true;
    try {
      const tracks: Track[] = [];
      for (const peer of room.remoteParticipants.values()) {
        for (const publication of peer.audioTrackPublications.values()) {
          if (publication.track && !publication.isMuted) tracks.push(publication.track);
          if (tracks.length === 12) break;
        }
        if (tracks.length === 12) break;
      }
      const result = await sample(tracks);
      if (result && !closed) await send(result);
    } catch {
      // Optional diagnostics must never interrupt media or retry a failed submission.
    } finally {
      busy = false;
    }
  }
  void tick();
  const timer = setInterval(tick, 30000);
  return () => {
    closed = true;
    clearInterval(timer);
  };
}
