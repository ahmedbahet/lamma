import { base, bonus } from './config';
export const points = (remaining: number, limit: number, accuracy: boolean) =>
  base + (accuracy ? 0 : Math.floor((bonus * Math.min(limit, Math.max(0, remaining))) / limit));
