export type Question = {
  id: string;
  ar: string;
  en: string;
  options: { id: string; label: string }[];
  key: string;
};
export type State = {
  ids: string[];
  deck: Question[];
  index: number;
  revealed: boolean;
  scores: Record<string, number>;
  answers: Record<string, { option: string; remaining: number }>;
  accuracyOnly: boolean;
  timerMs: number;
};
export function shuffle<T>(items: T[], random: () => number) {
  const pool = items.slice(),
    result: T[] = [];
  while (pool.length) result.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  return result;
}
