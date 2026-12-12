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
  {
    id: 'truth-or-dare',
    minPlayers: 2,
    maxPlayers: 10,
    minutes: 5,
    guestsAllowed: true,
    ranked: false,
    categories: ['light', 'creative'],
  },
  {
    id: 'would-you-rather',
    minPlayers: 2,
    maxPlayers: 20,
    minutes: 5,
    guestsAllowed: true,
    ranked: false,
    categories: ['social'],
  },
  {
    id: 'most-likely-to',
    minPlayers: 3,
    maxPlayers: 15,
    minutes: 5,
    guestsAllowed: true,
    ranked: false,
    categories: ['social'],
  },
  {
    id: 'compatibility',
    minPlayers: 2,
    maxPlayers: 2,
    minutes: 5,
    guestsAllowed: false,
    ranked: false,
    categories: ['social'],
  },
] as const;
