import { describe, expect, it } from 'vitest';
import { findScorer, pickScene } from './useGoalCelebration';

describe('goal celebration', () => {
  it('starts only when a point is added while watching', () => {
    expect(findScorer([0, 0], [1, 0])).toBe(0);
    expect(findScorer([2, 3], [2, 4])).toBe(1);
    expect(findScorer(null, [3, 2])).toBeNull(); // match resumed after a reload
    expect(findScorer([5, 3], [0, 0])).toBeNull(); // rematch
    expect(findScorer([1, 1], [1, 1])).toBeNull();
    expect(findScorer([1, 1], null)).toBeNull();
  });

  it('shows all four and never repeats one', () => {
    const shown = Array.from({ length: 300 }, () => pickScene());
    expect(new Set(shown).size).toBe(4);
    expect(shown.some((name, i) => i > 0 && name === shown[i - 1])).toBe(false);
  });
});
