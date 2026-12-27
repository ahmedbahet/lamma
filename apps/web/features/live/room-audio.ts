import type { Room, Track } from 'livekit-client';

type Timing = { pairId: string; totalSeconds: number; responses: number };
type Counters = { id: string; timestamp: number; received: number; lost: number; timing?: Timing };
function selectedTiming(report: RTCStatsReport, transportId: string): Timing | undefined {
  const transport = report.get(transportId);
  if (transport?.type !== 'transport' || !transport.selectedCandidatePairId) return;
  const pair = report.get(transport.selectedCandidatePairId);
  if (
    pair?.type !== 'candidate-pair' ||
    pair.state !== 'succeeded' ||
    !Number.isFinite(pair.totalRoundTripTime) ||
    pair.totalRoundTripTime < 0 ||
    !Number.isSafeInteger(pair.responsesReceived) ||
    pair.responsesReceived < 0
  )
    return;
  return {
    pairId: transport.selectedCandidatePairId,
    totalSeconds: pair.totalRoundTripTime,
    responses: pair.responsesReceived,
  };
}
type Sample = { peakJitterMs: number; lossBps: number; rttMs?: number };

// Only compare consecutive reports for the same inbound stream. Keep identifiers local.
export function audioSampler() {
  let previous = new Map<Track, Counters>();
  return async (tracks: Track[]): Promise<Sample | undefined> => {
    const next = new Map<Track, Counters>();
    let received = 0;
    let lost = 0;
    let peakJitterMs = 0;
    let maxRttMs = 0;
    let completeTiming = true;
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
          const timing = selectedTiming(report, stat.transportId);
          next.set(track, { id, timestamp, received: packetsReceived, lost: packetsLost, timing });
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
          // Do not substitute a default delay or reuse lifetime RTT when STUN samples are absent.
          const prior = before.timing;
          if (
            timing &&
            prior &&
            timing.pairId === prior.pairId &&
            timing.responses > prior.responses
          ) {
            const ms =
              (1000 * (timing.totalSeconds - prior.totalSeconds)) /
              (timing.responses - prior.responses);
            if (ms > 0 && ms <= 10000) maxRttMs = Math.max(maxRttMs, Math.round(ms));
            else completeTiming = false;
          } else completeTiming = false;
          received += delivered;
          lost += missing;
          peakJitterMs = Math.max(peakJitterMs, Math.round(jitter * 1000));
        });
      }),
    );
    previous = next;
    if (received + lost === 0) return;
    return {
      peakJitterMs,
      lossBps: Math.round((10000 * lost) / (received + lost)),
      ...(completeTiming && maxRttMs > 0 ? { rttMs: maxRttMs } : {}),
    };
  };
}

export function monitorRoomAudio(
  room: Room,
  send: (
    sample: { participants: number } | (Sample & { participants: number }),
  ) => Promise<unknown>,
) {
  const sample = audioSampler();
  let closed = false;
  let busy = false;
  async function tick(baseline = false) {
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
      if (baseline || closed || room.state !== 'connected') return;
      const participants = room.remoteParticipants.size + 1;
      if (participants <= 112) await send({ participants, ...result });
    } catch {
      // Optional diagnostics must never interrupt media or retry a failed submission.
    } finally {
      busy = false;
    }
  }
  void tick(true);
  const timer = setInterval(tick, 30000);
  return () => {
    closed = true;
    clearInterval(timer);
  };
}
