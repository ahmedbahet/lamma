'use client';

import { useContext, useState } from 'react';
import { liveCopy, settingsCopy } from '@lamma/localization';
import { Button, ErrorState, Toast } from '@lamma/ui';
import { saveDevice, savedDevice, type DeviceChoices, type DeviceKind, type DeviceScope } from '../live/device-preferences';
import { LocaleContext } from '../shell';

const kinds: Record<DeviceScope, readonly DeviceKind[]> = {
  call: ['audioinput', 'videoinput', 'audiooutput'],
  room: ['audioinput', 'audiooutput'],
};

export function DeviceControls({ scope }: { scope: DeviceScope }) {
  const locale = useContext(LocaleContext);
  const c = settingsCopy[locale];
  const live = liveCopy[locale];
  const [devices, setDevices] = useState<MediaDeviceInfo[]>();
  const [choices, setChoices] = useState<DeviceChoices>({});
  const [state, setState] = useState<'idle' | 'loading' | 'saved' | 'error'>('idle');
  const labels = { audioinput: live.microphone, videoinput: live.camera, audiooutput: live.speaker };

  async function loadDevices() {
    setState('loading');
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const output = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
      setDevices(list.filter((device) =>
        device.deviceId && kinds[scope].includes(device.kind) && (output || device.kind !== 'audiooutput'),
      ));
      setChoices(Object.fromEntries(kinds[scope].map((kind) => [kind, savedDevice(scope, kind)])));
      setState('idle');
    } catch {
      setState('error');
    }
  }

  return <section>
    <h2>{c.mediaDevices}</h2>
    <Button disabled={state === 'loading'} onClick={() => void loadDevices()}>{c.listDevices}</Button>
    {state === 'loading' && <p role="status">{live.connecting}</p>}
    {devices && kinds[scope].map((kind) => {
      const options = devices.filter((device) => device.kind === kind);
      const selected = choices[kind] ?? '';
      if (!options.length && !selected) return null;
      return <label className="flex min-h-11 flex-wrap items-center gap-2" key={kind}>
        {labels[kind]}
        <select className="min-h-11" value={selected} onChange={(event) => {
          const id = event.target.value;
          if (!saveDevice(scope, kind, id)) { setState('error'); return; }
          setChoices((previous) => ({ ...previous, [kind]: id }));
          setState('saved');
        }}>
          <option value="">{c.defaultDevice}</option>
          {selected && !options.some((device) => device.deviceId === selected) &&
            <option value={selected} disabled>{c.deviceUnavailable}</option>}
          {options.map(({ deviceId, label }, index) => <option key={deviceId} value={deviceId}>
            {label || live.device + ' ' + (index + 1)}
          </option>)}
        </select>
      </label>;
    })}
    {devices?.length === 0 && <p>{c.noDevices}</p>}
    {state === 'error' && <ErrorState label={live.retry} retry={() => void loadDevices()}>{live.deviceError}</ErrorState>}
    {state === 'saved' && <Toast>{c.deviceSaved}</Toast>}
  </section>;
}
