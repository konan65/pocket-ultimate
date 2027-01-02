import type { PlayerIndex } from '../engine/types';

type Scores = readonly [number, number];

/** Who has just scored, if anyone. Coming back to a match already going is not a goal. */
export function findScorer(before: Scores | null, now: Scores | null): PlayerIndex | null {
  if (!before || !now) return null;
  if (now[0] === before[0] + 1 && now[1] === before[1]) return 0;
  if (now[1] === before[1] + 1 && now[0] === before[0]) return 1;
  return null;
}
