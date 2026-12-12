import { createTextGame, type TextQuestion } from '../guess-emoji';

export const createPhrase = (questions: readonly TextQuestion[]) =>
  createTextGame('finish-the-phrase', questions);
