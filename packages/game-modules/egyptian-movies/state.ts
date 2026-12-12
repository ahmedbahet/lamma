export type MovieQuestion = {
  id: string;
  category: string;
  difficulty: number;
  ar: string;
  en: string;
  options: { id: string; label: string }[];
  key: string;
  source: string;
  reviewedAt: string | null;
};
export type State = {
  ids: string[];
  deck: MovieQuestion[];
  index: number;
  answers: Record<string, string>;
  scores: Record<string, number>;
  revealed: boolean;
};
