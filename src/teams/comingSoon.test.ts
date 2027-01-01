import { expect, it } from 'vitest';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, isComingSoon } from './index';

it('locks only the announced team, never the default ones', () => {
  expect(isComingSoon('festa-family')).toBe(true);
  expect(isComingSoon(DEFAULT_TEAM_P1.id)).toBe(false);
  expect(isComingSoon(DEFAULT_TEAM_P2.id)).toBe(false);
});
