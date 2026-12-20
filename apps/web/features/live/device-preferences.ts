import type { RoomOptions } from 'livekit-client';

export type DeviceScope = 'call' | 'room';
export type DeviceKind = 'audioinput' | 'audiooutput' | 'videoinput';
export type DeviceChoices = Partial<Record<DeviceKind, string>>;

export function supportedDeviceKind(scope: DeviceScope, kind: DeviceKind) {
  return scope === 'call' || kind !== 'videoinput';
}

function key(scope: DeviceScope, kind: DeviceKind) {
  return 'lamma.media.' + scope + '.' + kind;
}

export function savedDevice(scope: DeviceScope, kind: DeviceKind): string {
  if (!supportedDeviceKind(scope, kind)) return '';
  try { return localStorage.getItem(key(scope, kind)) ?? ''; } catch { return ''; }
}

export function saveDevice(scope: DeviceScope, kind: DeviceKind, id: string): boolean {
  if (!supportedDeviceKind(scope, kind)) return false;
  try {
    if (id) localStorage.setItem(key(scope, kind), id);
    else localStorage.removeItem(key(scope, kind));
    return true;
  } catch {
    return false;
  }
}

export function availableDevices(
  scope: DeviceScope, saved: DeviceChoices, available: readonly Pick<MediaDeviceInfo, 'kind' | 'deviceId'>[],
): DeviceChoices {
  const result: DeviceChoices = {};
  for (const kind of ['audioinput', 'audiooutput', 'videoinput'] as const) {
    const id = saved[kind];
    if (supportedDeviceKind(scope, kind) && id && available.some((device) => device.kind === kind && device.deviceId === id))
      result[kind] = id;
  }
  return result;
}

export function captureDefaults(choices: DeviceChoices): RoomOptions {
  return {
    ...(choices.audioinput ? { audioCaptureDefaults: { deviceId: { ideal: choices.audioinput } } } : {}),
    ...(choices.videoinput ? { videoCaptureDefaults: { deviceId: { ideal: choices.videoinput } } } : {}),
  };
}

export async function preferredMediaDevices(scope: DeviceScope): Promise<DeviceChoices> {
  const saved = {
    audioinput: savedDevice(scope, 'audioinput'),
    audiooutput: savedDevice(scope, 'audiooutput'),
    videoinput: savedDevice(scope, 'videoinput'),
  };
  if (!Object.values(saved).some(Boolean)) return {};
  try {
    return availableDevices(scope, saved, await navigator.mediaDevices.enumerateDevices());
  } catch {
    return {};
  }
}
