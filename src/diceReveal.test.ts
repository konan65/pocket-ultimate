import { expect, it } from 'vitest';
import { isGoalAttempt } from './diceReveal';

const before = (over: object) =>
  ({
    phase: 'OFFENSE_ROLL',
    pendingOffenseCard: { uid: 'x', typeId: 'blade' },
    pendingNeededRoll: 5,
    discZone: 2,
    attacker: 0,
    ...over,
  }) as Parameters<typeof isGoalAttempt>[0];

it('gives the close-up only to rolls that can score', () => {
  expect(isGoalAttempt(before({}))).toBe(true);
  expect(isGoalAttempt(before({ discZone: 1 }))).toBe(false);
  expect(isGoalAttempt(before({ discZone: 1, attacker: 1 }))).toBe(true);
  expect(isGoalAttempt(before({ discZone: 0, pendingOffenseCard: { uid: 'x', typeId: 'huck' } }))).toBe(true);
  expect(isGoalAttempt(before({ pendingNeededRoll: 7 }))).toBe(false);
  expect(isGoalAttempt(before({ phase: 'PULL_ROLL', pendingOffenseCard: null }))).toBe(false);
});
