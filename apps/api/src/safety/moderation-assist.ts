type Context = 'arabic' | 'franco_arabic' | 'mixed' | 'undetermined';

export interface ModerationAssist {
  suggest(text: string): Promise<{ languageContext: Context; requiresHumanReview: true }>;
}

export const mockModerationAssist: ModerationAssist = {
  async suggest(text) {
    const arabic = /\p{Script=Arabic}/u.test(text);
    const latin = /[a-z]/i.test(text);
    const franco = /\b[a-z]*[23789][a-z]+\b/i.test(text);
    const languageContext = arabic && latin ? 'mixed' : arabic ? 'arabic'
      : franco ? 'franco_arabic' : 'undetermined';
    return { languageContext, requiresHumanReview: true };
  },
};
