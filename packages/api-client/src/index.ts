import { healthResponse } from '@lamma/validation';
export * from './auth';
export async function health(base: string) {
  const response = await fetch(new URL('/health', base), { cache: 'no-store' });
  if (!response.ok) throw Error('HEALTH_CHECK_FAILED');
  return healthResponse.parse(await response.json());
}
export * from './profiles';
export * from './support';
export * from './interaction-settings';
export * from './privacy-rights';
export * from './notifications';
export * from './games';
export * from './social';
export { chats } from './messaging';
export { stories } from './stories';
export { home } from './home';
export { calls, liveRooms } from './live';
export { competition } from './competition';
export { economy } from './economy';
export { payments } from './payments';
export { dating } from './dating';
export * from './staff';
