'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@lamma/ui';
import { useChatCopy } from './common';

export function RecordVoice({
  disabled,
  send,
}: {
  disabled: boolean;
  send: (audio: Blob) => void;
}) {
  const c = useChatCopy();
  const cancel = useRef<() => void>(null);
  const mounted = useRef(false);
  const recorder = useRef<MediaRecorder>(null);
  const [state, setState] = useState<'idle' | 'permission' | 'recording' | 'failed'>('idle');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancel.current?.();
    };
  }, []);

  async function start() {
    setState('permission');
    let stream: MediaStream | undefined;
    try {
      if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices)
        throw Error('UNAVAILABLE');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tracks = stream.getTracks();
      if (!mounted.current) {
        tracks.forEach((track) => track.stop());
        return;
      }
      const mimeType = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const current = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      let discard = false;
      const release = () => {
        clearTimeout(timer);
        tracks.forEach((track) => track.stop());
        recorder.current = null;
        cancel.current = null;
      };
      const stop = () => {
        if (current.state !== 'inactive') current.stop();
      };
      current.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      current.onerror = () => {
        discard = true;
        release();
        if (mounted.current) setState('failed');
      };
      current.onstop = () => {
        release();
        if (!mounted.current || discard) return;
        const audio = new Blob(chunks, { type: current.mimeType || chunks[0]?.type });
        setState(audio.size ? 'idle' : 'failed');
        if (audio.size) send(audio);
      };
      current.start();
      recorder.current = current;
      cancel.current = () => {
        discard = true;
        stop();
        release();
        if (mounted.current) setState('idle');
      };
      const timer = setTimeout(stop, 179000);
      setState('recording');
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (mounted.current) setState('failed');
    }
  }

  if (state === 'recording')
    return (
      <div className="chat-row">
        <span role="status">{c.recordingVoice}</span>
        <Button
          onClick={() => {
            if (recorder.current?.state === 'recording') recorder.current.stop();
          }}
        >
          {c.sendVoice}
        </Button>
        <Button onClick={() => cancel.current?.()}>{c.cancelVoice}</Button>
      </div>
    );
  return (
    <div className="chat-row">
      <Button onClick={() => void start()} disabled={disabled || state === 'permission'}>
        {c.recordVoice}
      </Button>
      {state === 'failed' && <span role="alert">{c.voiceUnavailable}</span>}
    </div>
  );
}
