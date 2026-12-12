// Development fixtures only; production dictionary requires human review.
import type { WordDictionary } from './index';
export const developmentDictionary: WordDictionary = {
  entries: () => [
    { word: 'كتاب', rarity: 1 },
    { word: 'كتب', rarity: 1 },
    { word: 'باب', rarity: 1 },
    { word: 'بيت', rarity: 1 },
  ],
};
export const developmentLetterSets = ['كتابياب'];
