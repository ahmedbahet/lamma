export function socialFixtures(slug: string) {
  if (slug === 'compatibility')
    return [
      {
        id: 'morning',
        category: 'social',
        ar: 'بتحب تبدأ يوم الإجازة إزاي؟',
        en: 'How do you like to start a day off?',
        choices: [
          { ar: 'فطار هادي', en: 'A quiet breakfast' },
          { ar: 'تمشية بدري', en: 'An early walk' },
        ],
      },
      {
        id: 'story',
        category: 'social',
        ar: 'تختار حكاية إيه للسهرة؟',
        en: 'What kind of story would you pick for the evening?',
        choices: [
          { ar: 'حكاية مضحكة', en: 'A funny story' },
          { ar: 'حكاية غموض', en: 'A mystery' },
        ],
      },
    ];
  if (slug === 'most-likely-to')
    return [
      {
        id: 'picnic',
        category: 'social',
        ar: 'مين ممكن ينظّم فسحة في الجنينة؟',
        en: 'Who is most likely to organize a park picnic?',
      },
      {
        id: 'museum',
        category: 'social',
        ar: 'مين ممكن يكتشف متحف صغير في شارع جانبي؟',
        en: 'Who is most likely to discover a tiny museum on a side street?',
      },
    ];
  if (slug === 'would-you-rather')
    return [
      {
        id: 'travel',
        category: 'social',
        ar: 'لو هتسافر يوم، تختار إيه؟',
        en: 'Which day trip would you choose?',
        choices: [
          { ar: 'البحر', en: 'The sea' },
          { ar: 'الجبال', en: 'The mountains' },
        ],
      },
      {
        id: 'skill',
        category: 'social',
        ar: 'لو هتتعلم حاجة جديدة، تختار إيه؟',
        en: 'Which new skill would you learn?',
        choices: [
          { ar: 'الرسم', en: 'Drawing' },
          { ar: 'العزف', en: 'Playing music' },
        ],
      },
    ];
  if (slug === 'truth-or-dare')
    return [
      ['light', 'truth', 'إيه أكتر فصل بتحبه؟', 'Which season do you like most?'],
      ['light', 'truth', 'إيه أكلة بتحب تطبخها؟', 'What is a dish you like to cook?'],
      ['light', 'dare', 'اختار اسم مضحك لشجرة خيالية.', 'Pick a funny name for an imaginary tree.'],
      ['light', 'dare', 'فكّر في ٣ حاجات لونها أصفر.', 'Think of three yellow things.'],
      [
        'creative',
        'truth',
        'لو هتصمّم كوكب، السما هيبقى لونها إيه؟',
        'What color sky would your own planet have?',
      ],
      [
        'creative',
        'truth',
        'بتفضّل ترسم منظر بحر ولا جبل؟',
        'Would you rather draw a sea or a mountain?',
      ],
      [
        'creative',
        'dare',
        'اخترع اسم لمحطة قطر على القمر.',
        'Invent a name for a train station on the moon.',
      ],
      ['creative', 'dare', 'تخيّل عنوان كتاب بطلته سلحفاة.', 'Invent a book title about a turtle.'],
    ].map(([category, kind, ar, en], i) => ({
      id: 'prompt-' + i,
      category: category!,
      kind: kind!,
      ar: ar!,
      en: en!,
    }));
  if (slug !== 'bluff-master') return [];
  return [
    {
      id: 'moon',
      category: 'social',
      ar: 'في حكايتنا، البومة بتخبّي مفتاح القمر فين؟',
      en: 'In our story, where does the owl hide the key to the moon?',
      answer: { ar: 'جوه ساعة رملية', en: 'Inside an hourglass' },
      accepted: ['ساعة رملية', 'hourglass', 'in an hourglass'],
    },
    {
      id: 'boat',
      category: 'social',
      ar: 'في حكايتنا، القبطان سمّى مركبه إيه؟',
      en: 'In our story, what did the captain name the boat?',
      answer: { ar: 'البيجامة الطايرة', en: 'The Flying Pajamas' },
      accepted: ['البيجامة الطائرة', 'flying pajamas'],
    },
  ];
}
