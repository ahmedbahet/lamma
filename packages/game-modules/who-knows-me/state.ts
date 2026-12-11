export type State = {
  ids: string[];
  deck: number[];
  index: number;
  answers: Record<string, string | null>;
  scores: Record<string, number>;
  revealed: boolean;
};
export const subject = (s: State) => s.ids[s.index % s.ids.length]!;
