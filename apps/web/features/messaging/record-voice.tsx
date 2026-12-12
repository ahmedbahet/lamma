'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@lamma/ui';
import { useChatCopy } from './common';

function wave(chunks: Int16Array[]) {
  const bytes = chunks.reduce((size, chunk) => size + chunk.byteLength, 0);
  const header = new DataView(new ArrayBuffer(44));
  header.setUint32(0, 0x52494646);
  header.setUint32(4, 36 + bytes, true);
  header.setUint32(8, 0x57415645);
  header.setUint32(12, 0x666d7420);
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, 16000, true);
  header.setUint32(28, 32000, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  header.setUint32(36, 0x64617461);
  header.setUint32(40, bytes, true);
  const pcm = new DataView(new ArrayBuffer(bytes));
  let offset = 0;
  for (const chunk of chunks)
    for (const sample of chunk) {
      pcm.setInt16(offset, sample, true);
      offset += 2;
    }
  return new Blob([header.buffer, pcm.buffer], { type: 'audio/wav' });
}

export function RecordVoice({
  disabled,
  send,
}: {
  disabled: boolean;
  send: (audio: Blob) => void;
}) {
  const c = useChatCopy();
  const cancel = useRef<() => void>(null);
  const finish = useRef<() => void>(null);
  const failure = useRef('');
  const [state, setState] = useState<'mounting' | 'idle' | 'permission' | 'recording' | 'failed'>(
    'mounting',
  );
  useEffect(() => {
    setState('idle');
    return () => cancel.current?.();
  }, []);

  async function start() {
    setState('permission');
    let audio: AudioContext | undefined;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const release = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (audio && audio.state !== 'closed') void audio.close();
      cancel.current = null;
      finish.current = null;
    };
    cancel.current = release;
    let stage = 'devices';
    function failureAt(stage: string, error: unknown) {
      failure.current = stage + '/' + (error instanceof Error ? error.name : 'unknown');
    }
    function monitor<T>(stage: string, pending: Promise<T>) {
      return pending.catch((error: unknown) => {
        failureAt(stage, error);
        throw error;
      });
    }
    failure.current = '';
    try {
      if (!navigator.mediaDevices) throw Error('UNAVAILABLE');
      stage = 'context';
      audio = new AudioContext();
      stage = 'worklet';
      if (!audio.audioWorklet) throw Error('UNAVAILABLE');
      // Resume during the button gesture. Permission and module loading can outlast user activation.
      stage = 'resume';
      const ready = monitor(stage, audio.resume());
      stage = 'module';
      const loaded = monitor(stage, audio.audioWorklet.addModule('/voice-recorder.js'));
      stage = 'capture';
      const capture = monitor(stage, navigator.mediaDevices.getUserMedia({ audio: true })).then(
        (input) => {
          if (!active) input.getTracks().forEach((track) => track.stop());
          stream = input;
          return input;
        },
      );
      const [input] = await Promise.all([capture, ready, loaded]);
      if (!active) return;
      const chunks: Int16Array[] = [];
      stage = 'node';
      const recorder = new AudioWorkletNode(audio, 'lamma-voice', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: 'explicit',
      });
      stage = 'source';
      const source = audio.createMediaStreamSource(input);
      stage = 'connect';
      source.connect(recorder).connect(audio.destination);
      recorder.port.onmessage = (event: MessageEvent<Int16Array | null>) => {
        if (!active) return;
        if (event.data) {
          chunks.push(event.data);
          return;
        }
        release();
        setState(chunks.length ? 'idle' : 'failed');
        if (chunks.length) send(wave(chunks));
      };
      recorder.onprocessorerror = () => {
        if (!active) return;
        failure.current = 'processor';
        release();
        setState('failed');
      };
      finish.current = () => recorder.port.postMessage(null);
      timer = setTimeout(finish.current, 179000);
      setState('recording');
    } catch (error) {
      if (active) {
        if (!failure.current) failureAt(stage, error);
        release();
        setState('failed');
      }
    }
  }

  if (state === 'recording')
    return (
      <div className="chat-row" data-voice-state={state}>
        <span role="status">{c.recordingVoice}</span>
        <Button onClick={() => finish.current?.()}>{c.sendVoice}</Button>
        <Button
          onClick={() => {
            cancel.current?.();
            setState('idle');
          }}
        >
          {c.cancelVoice}
        </Button>
      </div>
    );
  return (
    <div
      className="chat-row"
      data-voice-state={state === 'failed' ? state + '/' + failure.current : state}
    >
      <Button
        onClick={() => void start()}
        disabled={disabled || state === 'permission' || state === 'mounting'}
      >
        {c.recordVoice}
      </Button>
      {state === 'failed' && <span role="alert">{c.voiceUnavailable}</span>}
      {state === 'permission' && <span role="status">{c.loading}</span>}
    </div>
  );
}
