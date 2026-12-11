import { reward } from './config';
import { subject, type State } from './state';
export function score(s: State) {
  const key = s.answers[subject(s)];
  return Object.fromEntries(
    s.ids.map((id) => [
      id,
      s.scores[id]! + (key && id !== subject(s) && s.answers[id] === key ? reward : 0),
    ]),
  );
}
