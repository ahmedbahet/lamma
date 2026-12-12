import { z } from 'zod';
import { bilingual, socialPrompt } from '../social-content';

export const bluffPrompt = socialPrompt.extend({
  answer: bilingual,
  accepted: z.array(z.string().min(1)),
});
export type BluffPrompt = z.infer<typeof bluffPrompt>;
export type Choice = { id: string; label: string; author: string | null };
export type State = {
  players: string[];
  deck: BluffPrompt[];
  index: number;
  language: 'ar' | 'en';
  stage: 'bluff' | 'vote' | 'reveal';
  bluffs: Record<string, string>;
  options: Choice[];
  votes: Record<string, string>;
  scores: Record<string, number>;
};
