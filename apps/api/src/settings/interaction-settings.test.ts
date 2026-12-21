import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { defaultInteractionSettings, interactionSettingsPatch } from '@lamma/validation';
import { acceptsInteraction, getInteractionSettings } from './interaction-settings.repository';

it('preserves existing choices for accounts with no settings row', async () => {
  const tx = { userInteractionSettings: { findUnique: vi.fn().mockResolvedValue(null) } } as unknown as Transaction;
  expect(await getInteractionSettings(tx, 'user')).toEqual(defaultInteractionSettings);
  expect(await acceptsInteraction(tx, 'sender', 'user', 'incomingCalls')).toBe(true);
});

it('checks the recipient preference and denies missing relationship evidence', async () => {
  const settings = vi.fn().mockResolvedValue({
    ...defaultInteractionSettings, friendRequests: 'MUTUAL_FRIENDS', messageRequests: 'FRIENDS',
    incomingCalls: 'FRIENDS', roomInvitations: 'NONE',
  });
  const friendship = vi.fn().mockResolvedValue(null);
  const mutual = vi.fn().mockResolvedValue([{ allowed: false }]);
  const tx = { userInteractionSettings: { findUnique: settings }, friendship: { findUnique: friendship },
    $queryRaw: mutual } as unknown as Transaction;
  expect(await acceptsInteraction(tx, 'a', 'b', 'friendRequests')).toBe(false);
  expect(await acceptsInteraction(tx, 'a', 'b', 'messageRequests')).toBe(false);
  expect(await acceptsInteraction(tx, 'a', 'b', 'incomingCalls')).toBe(false);
  expect(await acceptsInteraction(tx, 'a', 'b', 'roomInvitations')).toBe(false);
  expect(settings).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'b' } }));
  friendship.mockResolvedValue({ lowId: 'a', highId: 'b' });
  mutual.mockResolvedValue([{ allowed: true }]);
  expect(await acceptsInteraction(tx, 'a', 'b', 'incomingCalls')).toBe(true);
  expect(await acceptsInteraction(tx, 'a', 'b', 'friendRequests')).toBe(true);
  expect(await acceptsInteraction(tx, 'a', 'b', 'roomInvitations')).toBe(false);
});

it('rejects ownership overrides and unsupported audiences', () => {
  expect(interactionSettingsPatch.safeParse({ userId: 'other', incomingCalls: 'NONE' }).success).toBe(false);
  expect(interactionSettingsPatch.safeParse({ messageRequests: 'NONE' }).success).toBe(false);
});
