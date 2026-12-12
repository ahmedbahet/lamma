import { expect, it } from 'vitest';
import { allowedSocialText } from '../social-text';

it.each(['SHIT', 'اُقْتُلْ نَفْسَك', 'go, die!', 'كـسـمـك', 'hi\u202E world', '...'])(
  'rejects unsafe or empty normalized text %j',
  (input) => expect(allowedSocialText(input)).toBe(false),
);
it.each(['اشتريت ساعة رملية', 'My class is going on a trip.', 'في الصندوق ٣ مفاتيح'])(
  'allows ordinary text %j',
  (input) => expect(allowedSocialText(input)).toBe(true),
);
