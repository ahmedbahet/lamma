import { expect, it } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { canReportVisibleSubmission } from './report-visibility';

it('allows only other players’ clues and remarks visible in the current Impostor stage', () => {
  const impostor = {
    stage: 'discussion', role: 'crew', category: { ar: 'صنف', en: 'category' },
    clues: [{ seat: 2, text: 'synthetic' }], remarks: [], candidates: [], answered: false,
  };
  const playerId = randomUUIDv7();
  const base = { gameId: 'secret-impostor', phase: 'ROUND_ACTIVE', playerId, ownSeat: 1,
    view: { scores: { [playerId]: 0 }, impostor }, state: {} };
  expect(canReportVisibleSubmission({ ...base, submission: { kind: 'clue', seat: 2 } })).toBe(true);
  expect(canReportVisibleSubmission({ ...base, submission: { kind: 'clue', seat: 1 } })).toBe(false);
  expect(canReportVisibleSubmission({ ...base, submission: { kind: 'remark', seat: 2 } })).toBe(false);
  expect(canReportVisibleSubmission({ ...base, view: { ...base.view, impostor: { ...impostor, stage: 'vote', remarks: [{ seat: 2, text: 'synthetic' }] } }, submission: { kind: 'remark', seat: 2 } })).toBe(true);
  expect(canReportVisibleSubmission({ ...base, phase: 'COUNTDOWN', submission: { kind: 'clue', seat: 2 } })).toBe(false);
  expect(canReportVisibleSubmission({ ...base, view: { ...base.view, impostor: { ...impostor, stage: 'clue' } }, submission: { kind: 'clue', seat: 2 } })).toBe(false);
});

it('allows a visible player bluff but rejects the true answer, own and hidden choices', () => {
  const options = [
    { id: 'other', label: 'synthetic', disabled: false },
    { id: 'own', label: 'synthetic own', disabled: true },
    { id: 'truth', label: 'synthetic answer', disabled: false },
  ];
  const base = { gameId: 'bluff-master', phase: 'ROUND_ACTIVE', playerId: 'one', ownSeat: 1,
    view: { ar: '', en: '', scores: {}, answered: false, bluff: { stage: 'vote', options } },
    state: { options: [{ id: 'other', author: 'two' }, { id: 'own', author: 'one' }, { id: 'truth', author: null }, { id: 'hidden', author: 'two' }] } };
  for (const [optionId, allowed] of [['other', true], ['own', false], ['truth', false], ['hidden', false]] as const)
    expect(canReportVisibleSubmission({ ...base, submission: { kind: 'bluff', optionId } })).toBe(allowed);
  expect(canReportVisibleSubmission({ ...base, gameId: 'other', submission: { kind: 'bluff', optionId: 'other' } })).toBe(false);
});
