import { z } from 'zod';

export const bilingual = z.object({ ar: z.string().min(1), en: z.string().min(1) });
export const socialPrompt = bilingual.extend({
  id: z.string().min(1),
  category: z.string().min(1),
});

export const socialCatalog = [
  {
    id: 'bluff-master',
    minPlayers: 3,
    maxPlayers: 10,
    minutes: 10,
    guestsAllowed: true,
    ranked: false,
    categories: ['social'],
  },
] as const;
