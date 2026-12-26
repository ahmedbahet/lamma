'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { calls, dating, liveRooms } from '@lamma/api-client';
import { Button, Card } from '@lamma/ui';
import type { Participant, Room, Track } from 'livekit-client';
import { monitorRoomAudio } from './room-audio';
import { useLiveCopy } from './common';
import { captureDefaults, preferredMediaDevices, saveDevice, type DeviceKind } from './device-preferences';

type Status = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

function TrackElement({ track, video, muted }: { track: Track; video?: boolean; muted: boolean }) {
  const element = useRef<HTMLMediaElement | null>(null);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    track.attach(node);
    return () => {
      track.detach(node);
    };
  }, [track]);
  return video ? (
    <video
      ref={(node) => {
        element.current = node;
      }}
      autoPlay
      muted={muted}
      playsInline
    />
  ) : (
    <audio
      ref={(node) => {
        element.current = node;
      }}
      autoPlay
      muted={muted}
    />
  );
}

function Person({ person, name, local }: { person: Participant; name: string; local: boolean }) {
  const c = useLiveCopy();
  const [muted, setMuted] = useState(false);
  const audio = [...person.audioTrackPublications.values()].find(
    (publication) => publication.track,
  )?.track;
  const video = [...person.videoTrackPublications.values()].find(
    (publication) => publication.track && !publication.isMuted,
  )?.track;
  return (
    <Card
      className="live-person"
      data-testid={local ? 'local-media-person' : 'remote-media-person'}
    >
      <bdi>{name || c.guest}</bdi>
      <p
        data-testid={local ? 'local-mic-status' : 'remote-mic-status'}
        data-mic={person.isMicrophoneEnabled ? 'on' : 'off'}
      >
        {person.isMicrophoneEnabled ? c.micOn : c.micOff}
      </p>
      {video && <TrackElement track={video} video muted />}
      {!local && audio && (
        <>
          <TrackElement track={audio} muted={muted} />
          <Button type="button" aria-pressed={muted} onClick={() => setMuted(!muted)}>
            {muted ? c.localUnmute : c.localMute}
          </Button>
        </>
      )}
    </Card>
  );
}

export function MediaPanel({
  id,
  scope,
  people,
  microphone,
  video,
}: {
  id: string;
  scope: 'room' | 'call' | 'dating';
  people: readonly { id: string; displayName: string }[];
  microphone: boolean;
  video: boolean;
}) {
  const c = useLiveCopy();
  const [room, setRoom] = useState<Room | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [attempt, retry] = useReducer((count: number) => count + 1, 0);
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const [deviceList, setDeviceList] = useState<MediaDeviceInfo[]>([]);
  const [deviceFailure, setDeviceFailure] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let closed = false;
    let current: Room | undefined;
    function devices() {
      void navigator.mediaDevices
        ?.enumerateDevices()
        .then((list) => {
          if (!closed) setDeviceList(list.filter(({ deviceId }) => !!deviceId));
        })
        .catch(() => {});
    }
    async function connect() {
      const { Room: LiveRoom, RoomEvent } = await import('livekit-client');
      if (closed) return;
      const grant = await (scope === 'room'
        ? liveRooms.join(id)
        : scope === 'dating'
          ? dating.joinRoom(id)
          : calls.token(id));
      if (closed) return;
      const preferred = scope === 'dating' ? {} : await preferredMediaDevices(scope);
      if (closed) return;
      const instance = (current = new LiveRoom({ adaptiveStream: true, dynacast: true, ...captureDefaults(preferred) }));
      for (const event of [
        RoomEvent.ParticipantConnected,
        RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackPublished,
        RoomEvent.TrackUnpublished,
        RoomEvent.TrackSubscribed,
        RoomEvent.TrackUnsubscribed,
        RoomEvent.TrackMuted,
        RoomEvent.TrackUnmuted,
        RoomEvent.AudioPlaybackStatusChanged,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
      ]) {
        instance.on(event, refresh);
      }
      instance.on(RoomEvent.Reconnecting, () => {
        if (!closed) setStatus('reconnecting');
      });
      instance.on(RoomEvent.Reconnected, () => {
        if (!closed) setStatus('connected');
      });
      instance.on(RoomEvent.Disconnected, () => {
        if (!closed) setStatus('disconnected');
      });
      await instance.connect(grant.url, grant.token);
      if (closed) return;
      if (preferred.audiooutput && typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype)
        await instance.switchActiveDevice('audiooutput', preferred.audiooutput).catch(() => false);
      if (closed) return;
      setRoom(instance);
      setStatus('connected');
      devices();
    }
    setRoom(null);
    setStatus('connecting');
    setDeviceFailure(false);
    void connect().catch(() => {
      if (!closed) setStatus('disconnected');
    });
    navigator.mediaDevices?.addEventListener('devicechange', devices);
    return () => {
      closed = true;
      navigator.mediaDevices?.removeEventListener('devicechange', devices);
      current?.removeAllListeners();
      void current?.disconnect(true).catch(() => {});
    };
  }, [scope, id, attempt]);

  useEffect(() => {
    if (scope !== 'room' || status !== 'connected' || !room) return;
    return monitorRoomAudio(room, (sample) => liveRooms.quality({ roomId: id, ...sample }));
  }, [scope, id, status, room]);

  async function ownMedia(update: (current: Room) => Promise<unknown>) {
    if (!room || busy) return;
    setBusy(true);
    setDeviceFailure(false);
    try {
      await update(room);
      const list = await navigator.mediaDevices?.enumerateDevices();
      if (list) setDeviceList(list.filter(({ deviceId }) => !!deviceId));
      refresh();
    } catch {
      setDeviceFailure(true);
    } finally {
      setBusy(false);
    }
  }

  function devices(kind: DeviceKind, label: string) {
    const choices = deviceList.filter((device) => device.kind === kind);
    if (!room || !choices.length) return null;
    return (
      <label>
        {label}{' '}
        <select
          value={room.getActiveDevice(kind) ?? choices[0]?.deviceId}
          disabled={busy}
          onChange={(event) => {
            const device = event.target.value;
            void ownMedia(async (current) => {
              if (!(await current.switchActiveDevice(kind, device))) throw Error('UNAVAILABLE');
              if (scope !== 'dating') saveDevice(scope, kind, device);
            });
          }}
        >
          {choices.map(({ deviceId, label: name }, i) => (
            <option key={deviceId} value={deviceId}>
              {name || c.device + ' ' + (i + 1)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function name(person: Participant) {
    return people.find((entry) => entry.id === person.identity)?.displayName ?? '';
  }

  return (
    <section className="live-media">
      <p role="status" data-testid="live-media-state" data-state={status}>
        {c[status]}
      </p>
      {status === 'disconnected' && (
        <Button type="button" onClick={retry}>
          {c.retry}
        </Button>
      )}
      {room && status === 'connected' && (
        <>
          <div className="live-stage">
            <Person
              key={room.localParticipant.identity}
              person={room.localParticipant}
              name={name(room.localParticipant)}
              local
            />
            {[...room.remoteParticipants.values()].map((person) => (
              <Person key={person.identity} person={person} name={name(person)} local={false} />
            ))}
          </div>
          <div className="live-actions">
            {!room.canPlaybackAudio && (
              <Button
                type="button"
                disabled={busy}
                onClick={() => void ownMedia((current) => current.startAudio())}
              >
                {c.sound}
              </Button>
            )}
            {microphone && (
              <Button
                type="button"
                disabled={busy}
                data-testid="media-microphone"
                aria-pressed={room.localParticipant.isMicrophoneEnabled}
                onClick={() =>
                  void ownMedia((current) =>
                    current.localParticipant.setMicrophoneEnabled(
                      !current.localParticipant.isMicrophoneEnabled,
                    ),
                  )
                }
              >
                {room.localParticipant.isMicrophoneEnabled ? c.micOn : c.micOff}
              </Button>
            )}
            {video && (
              <Button
                type="button"
                disabled={busy}
                aria-pressed={room.localParticipant.isCameraEnabled}
                onClick={() =>
                  void ownMedia((current) =>
                    current.localParticipant.setCameraEnabled(
                      !current.localParticipant.isCameraEnabled,
                    ),
                  )
                }
              >
                {room.localParticipant.isCameraEnabled ? c.cameraOn : c.cameraOff}
              </Button>
            )}
          </div>
          <div className="live-form">
            {microphone && devices('audioinput', c.microphone)}
            {video && devices('videoinput', c.camera)}
            {typeof HTMLMediaElement !== 'undefined' &&
              'setSinkId' in HTMLMediaElement.prototype &&
              devices('audiooutput', c.speaker)}
          </div>
          {deviceFailure && <p role="alert">{c.deviceError}</p>}
        </>
      )}
    </section>
  );
}
