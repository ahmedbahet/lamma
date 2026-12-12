export function socialFixtures(slug: string) {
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
