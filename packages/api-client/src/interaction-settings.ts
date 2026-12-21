import { interactionSettings, interactionSettingsPatch, type InteractionSettings } from '@lamma/validation';
import { call } from './profiles';

export const interactionPreferences = {
  get: () => call('settings/interactions', interactionSettings),
  update: (patch: Partial<InteractionSettings>) =>
    call('settings/interactions', interactionSettings, interactionSettingsPatch.parse(patch), 'PATCH'),
};
