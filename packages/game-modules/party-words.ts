import { z } from 'zod';

export const secretWord = z.object({
  id: z.string().min(1),
  ar: z.string().min(1).max(80),
  en: z.string().min(1).max(80),
  accepted: z.array(z.string().min(1)).min(1),
  category: z.object({ ar: z.string().min(1), en: z.string().min(1) }),
});
export type SecretWord = z.infer<typeof secretWord>;

export const wordFixtures: SecretWord[] = [
  ['fan', 'مروحة', 'fan'],
  ['key', 'مفتاح', 'key'],
  ['clock', 'ساعة', 'clock'],
  ['chair', 'كرسي', 'chair'],
  ['lamp', 'لمبة', 'lamp'],
  ['mirror', 'مراية', 'mirror'],
].map(([id, ar, en]) => ({
  id: id!,
  ar: ar!,
  en: en!,
  accepted: [ar!, en!],
  category: { ar: 'حاجات في البيت', en: 'Around the house' },
}));
