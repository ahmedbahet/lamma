'use client';

import { useQuery } from '@tanstack/react-query';
import { profiles } from '@lamma/api-client';
import { Button } from '@lamma/ui';
import type { MessageView } from '@lamma/validation';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ChatState, useChatCopy } from './common';

export function Attachment({
  attachment,
  disabled,
}: {
  attachment: NonNullable<MessageView['attachment']>;
  disabled: boolean;
}) {
  const c = useChatCopy();
  const [requested, setRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const voice = !!attachment.waveform;
  const label = voice ? c.openVoice : attachment.video ? c.openVideo : c.openPhoto;
  const source = useQuery({
    queryKey: [voice ? 'voice-note' : 'chats', 'attachment', attachment.id],
    queryFn: async ({ signal }) => {
      const content = await profiles.link(
        attachment.id,
        voice ? 'voice' : attachment.video ? 'video' : 'display',
      );
      // Fetch the bounded note once with session credentials. WebKit's media loader
      // can abort its own range requests before playback begins.
      if (voice) {
        const response = await fetch(content.url, {
          signal,
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!response.ok || response.headers.get('content-type') !== 'audio/mp4')
          throw Error('UNAVAILABLE');
        return { clip: await response.blob() };
      }
      const poster = attachment.video ? await profiles.link(attachment.id, 'poster') : undefined;
      return { ...content, poster: poster?.url };
    },
    enabled: requested && !disabled,
    staleTime: 90000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const clip = source.data?.clip;
  useEffect(() => {
    const player = audio.current;
    if (!player || !clip || failed) return;
    const url = URL.createObjectURL(clip);
    player.src = url;
    return () => {
      player.pause();
      player.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [clip, failed]);
  if (!requested)
    return (
      <Button disabled={disabled} onClick={() => setRequested(true)}>
        {label}
      </Button>
    );
  return (
    <ChatState
      waiting={source.isPending}
      failure={source.error ?? (failed ? Error('UNAVAILABLE') : null)}
      retry={() => {
        setFailed(false);
        if (!disabled) void source.refetch();
      }}
    >
      {source.data &&
        (source.data.clip ? (
          <div>
            <div aria-hidden="true" className="chat-waveform">
              {attachment.waveform?.map((value, index) => (
                <span key={index} style={{ blockSize: Math.max(value, 8) + '%' }} />
              ))}
            </div>
            <audio
              aria-label={label}
              ref={audio}
              controls
              preload="metadata"
              onError={() => setFailed(true)}
            />
            <label className="chat-row">
              {c.voiceSpeed}
              <select
                defaultValue="1"
                onChange={(event) => {
                  if (audio.current) audio.current.playbackRate = Number(event.target.value);
                }}
              >
                {[1, 1.25, 1.5, 2].map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : attachment.video ? (
          <video
            aria-label={label}
            src={source.data.url}
            poster={source.data.poster}
            controls
            playsInline
            preload="metadata"
            onError={() => setFailed(true)}
          />
        ) : (
          <Image
            src={source.data.url}
            alt={label}
            width={320}
            height={240}
            unoptimized
            onError={() => setFailed(true)}
          />
        ))}
    </ChatState>
  );
}
