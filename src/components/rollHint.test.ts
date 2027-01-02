import { expect, it } from 'vitest';
import { rollHint, waitingRollKind } from './rollHint';

it('knows which die is waited for', () => {
  expect(waitingRollKind('OFFENSE_ROLL')).toBe('throw');
  expect(waitingRollKind('PULL_ROLL')).toBe('pull');
  expect(waitingRollKind('PULL_6_CATCH_ROLL')).toBe('pull_catch');
  expect(waitingRollKind('OFFENSE_PLAY')).toBeNull();
});

it('tells what a 1 does to a throw', () => {
  expect(rollHint('throw')).toContain('Con 1 il lancio è sempre bloccato');
  expect(rollHint('pull_catch')).toContain('1 o 2');
});
