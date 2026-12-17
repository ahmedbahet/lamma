import { expect, it } from 'vitest';
import { nextStage, type Finished } from './brackets';

const entries = Array.from({ length: 8 }, (_, n) => ({ id: String(n + 1), seed: n + 1 }));

it.each([
  ['SINGLE', 7], ['DOUBLE', 14], ['ROUND_ROBIN', 28], ['GROUPS', 15],
])('finishes %s scheduling with %d fixtures when the lower seed number wins', (format, total) => {
  const history: Finished[] = [];
  for (let i = 0; i < 32; i++) {
    const next = nextStage(format, entries, history);
    if ('winner' in next) {
      expect(next.winner).toBe('1');
      expect(history).toHaveLength(total);
      return;
    }
    expect(next.pairs.length).toBeGreaterThan(0);
    for (const pair of next.pairs) history.push({ ...pair, winnerId: pair.aId, outcome: 'PLAYED' });
  }
  throw Error('Tournament did not finish');
});

it('adds the second final when the unbeaten player loses the first final', () => {
  const two = entries.slice(0, 2);
  const history = [{ aId: '1', bId: '2', winnerId: '1', outcome: 'PLAYED' }];
  expect(nextStage('DOUBLE', two, history)).toMatchObject({ pairs: [{ aId: '1', bId: '2' }] });
  history.push({ aId: '1', bId: '2', winnerId: '2', outcome: 'PLAYED' });
  expect(nextStage('DOUBLE', two, history)).toMatchObject({ pairs: [{ aId: '1', bId: '2' }] });
  history.push({ aId: '1', bId: '2', winnerId: '2', outcome: 'PLAYED' });
  expect(nextStage('DOUBLE', two, history)).toEqual({ winner: '2' });
});
