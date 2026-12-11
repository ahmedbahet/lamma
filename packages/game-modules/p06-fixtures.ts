// Synthetic development fixtures, never reviewed production content.
export const p06Slugs = [
  'egyptian-movies',
  'football-quiz',
  'guess-emoji',
  'finish-the-phrase',
  'riddles',
] as const;
export type P06Slug = (typeof p06Slugs)[number];
const emoji = [
  ['🌙', 'قمر', 'moon'],
  ['☀️', 'شمس', 'sun'],
  ['🐱', 'قطة', 'cat'],
  ['🐶', 'كلب', 'dog'],
  ['🚗', 'عربية', 'car'],
  ['🚲', 'عجلة', 'bicycle'],
  ['🏠', 'بيت', 'house'],
  ['🌳', 'شجرة', 'tree'],
  ['🍎', 'تفاحة', 'apple'],
  ['🍌', 'موز', 'banana'],
  ['🐟', 'سمكة', 'fish'],
  ['🐦', 'عصفور', 'bird'],
  ['📚', 'كتب', 'books'],
  ['🔑', 'مفتاح', 'key'],
  ['⌚', 'ساعة', 'watch'],
  ['🚂', 'قطار', 'train'],
  ['☕', 'قهوة', 'coffee'],
  ['⚽', 'كرة', 'football'],
  ['🌧️', 'مطر', 'rain'],
  ['🎈', 'بالونة', 'balloon'],
] as const;
const phrases = [
  ['الصبر مفتاح', 'الفرج'],
  ['الوقت كالسيف إن لم تقطعه', 'قطعك'],
  ['على قد لحافك مد', 'رجليك'],
  ['اللي فات', 'مات'],
  ['إيد واحدة ما', 'تسقفش'],
  ['اسأل مجرب ولا تسأل', 'طبيب'],
  ['الجار قبل', 'الدار'],
  ['العين بصيرة والإيد', 'قصيرة'],
  ['في التأني السلامة وفي العجلة', 'الندامة'],
  ['من جد', 'وجد'],
  ['من زرع', 'حصد'],
  ['لكل مقام', 'مقال'],
  ['الوقاية خير من', 'العلاج'],
  ['الطيور على أشكالها', 'تقع'],
  ['كما تدين', 'تدان'],
  ['الحاجة أم', 'الاختراع'],
  ['الكتاب من عنوانه', 'يبان'],
  ['الباب اللي يجيلك منه الريح سده و', 'استريح'],
  ['اللي اختشوا', 'ماتوا'],
  ['القناعة كنز لا', 'يفنى'],
] as const;
export function fixtureQuestions(slug: P06Slug) {
  return Array.from({ length: 20 }, (_, i) => {
    const number = String(i + 1);
    const base = {
      id: `${slug}-${number}`,
      ar: `سؤال تجريبي ${number}`,
      en: `Test question ${number}`,
      category: i % 2 ? 'actors' : 'periods',
      difficulty: Math.floor(i / 7) + 1,
    };
    if (slug === 'egyptian-movies' || slug === 'football-quiz')
      return {
        ...base,
        ar:
          slug === 'egyptian-movies'
            ? `في الفيلم الخيالي ${number}، رقم البطل كام؟`
            : `في مباراة خيالية سجل الفريق ${number} هدف. كام هدف سجل؟`,
        en:
          slug === 'egyptian-movies'
            ? `In fictional film ${number}, what is the lead character's number?`
            : `In a fictional match a team scored ${number} goals. How many goals?`,
        source: 'Synthetic test fixture',
        reviewedAt: null,
        currentSeason: slug === 'football-quiz' && i >= 18,
        options: ['a', 'b', 'c', 'd'].map((id, j) => ({ id, label: String(i + 1 + j) })),
        key: 'a',
      };
    if (slug === 'guess-emoji') {
      const [prompt, ar, en] = emoji[i]!;
      return { ...base, ar: prompt, en: prompt, accepted: [ar, en] };
    }
    if (slug === 'finish-the-phrase') {
      const [prompt, answer] = phrases[i]!;
      return { ...base, ar: `${prompt} …`, en: `${prompt} …`, accepted: [answer] };
    }
    return {
      ...base,
      ar: `معاك ${number} تفاحة وأخدت واحدة كمان. معاك كام؟`,
      en: `You have ${number} apples and take one more. How many?`,
      accepted: [String(i + 2)],
      ...(slug === 'riddles'
        ? { hint: { ar: 'زود واحد على العدد', en: 'Add one to the number' } }
        : {}),
    };
  });
}
