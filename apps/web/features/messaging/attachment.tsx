'use client';

import { useQuery } from '@tanstack/react-query';
import { profiles } from '@lamma/api-client';
import { Button } from '@lamma/ui';
import type { MessageView } from '@lamma/validation';
import Image from 'next/image';
import { useRef, useState } from 'react';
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
    queryKey: ['chats', 'attachment', attachment.id],
    queryFn: async () => {
      const content = await profiles.link(
        attachment.id,
        voice ? 'voice' : attachment.video ? 'video' : 'display',
      );
      const poster = attachment.video ? await profiles.link(attachment.id, 'poster') : undefined;
      return { ...content, poster: poster?.url };
    },
    enabled: requested && !disabled,
    staleTime: 90000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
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
        (voice ? (
          <div>
            <div aria-hidden="true" className="chat-waveform">
              {attachment.waveform?.map((value, index) => (
                <span key={index} style={{ blockSize: Math.max(value, 8) + '%' }} />
              ))}
            </div>
            <audio
              aria-label={label}
              ref={audio}
              src={source.data.url}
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
