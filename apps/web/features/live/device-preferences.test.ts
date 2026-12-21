import { expect, it } from 'vitest';
import { availableDevices, captureDefaults } from './device-preferences';

it('uses only saved devices that are visible in the current browser and scope', () => {
  const saved = { audioinput: 'mic', videoinput: 'camera', audiooutput: 'missing-speaker' };
  const devices = [
    { kind: 'audioinput', deviceId: 'mic' },
    { kind: 'videoinput', deviceId: 'camera' },
    { kind: 'audiooutput', deviceId: 'current-speaker' },
  ] as const;
  expect(availableDevices('call', saved, devices)).toEqual({ audioinput: 'mic', videoinput: 'camera' });
  expect(availableDevices('room', saved, devices)).toEqual({ audioinput: 'mic' });
  expect(availableDevices('call', saved, [])).toEqual({});
});

it('configures capture defaults without enabling a microphone or camera', () => {
  expect(captureDefaults({ audioinput: 'mic', videoinput: 'camera', audiooutput: 'speaker' })).toEqual({
    audioCaptureDefaults: { deviceId: { ideal: 'mic' } },
    videoCaptureDefaults: { deviceId: { ideal: 'camera' } },
  });
  expect(captureDefaults({})).toEqual({});
});
