import { useEffect, useState } from 'react';
import type { PlayerIndex } from '../engine/types';
import { RANDOM_SCENES, isGoalArtReady, isSapucReady, preloadGoalArt, preloadKitArt, type SceneName } from './scenes';

export interface Goal {
  scorer: PlayerIndex;
  /** Score before this goal: scorer and opponent */
  before: [number, number];
  scene: SceneName;
}

type Scores = readonly [number, number];

/** Who has just scored, if anyone. Coming back to a match already going is not a goal. */
export function findScorer(before: Scores | null, now: Scores | null): PlayerIndex | null {
  if (!before || !now) return null;
  if (now[0] === before[0] + 1 && now[1] === before[1]) return 0;
  if (now[1] === before[1] + 1 && now[0] === before[0]) return 1;
  return null;
}

let last: SceneName | null = null;
/** Any of the four, never the same twice in a row. */
export function pickScene(random = Math.random): SceneName {
  const choice = RANDOM_SCENES.filter((name) => name !== last);
  last = choice[Math.floor(random() * choice.length)];
  return last;
}

/**
 * Watches the score and hands over the celebration to show.
 * `active` starts the download of the pictures. `onFallback` runs if they are not there yet.
 */
export function useGoalCelebration(
  scores: Scores | null,
  active: boolean,
  /** One of the teams has a kit of its own to download */
  ownKit: boolean,
  /** Scored by Sapuc, who has a scene for himself */
  bySapuc: boolean,
  setGoal: (goal: Goal | null) => void,
  onFallback: (scorer: PlayerIndex) => void,
): void {
  const [seen, setSeen] = useState<Scores | null>(scores);
  const [missed, setMissed] = useState<{ scorer: PlayerIndex } | null>(null);

  if (scores?.[0] !== seen?.[0] || scores?.[1] !== seen?.[1]) {
    setSeen(scores);
    const scorer = findScorer(seen, scores);
    if (scorer === null || !seen) setGoal(null);
    else if (isGoalArtReady()) {
      setGoal({ scorer, before: [seen[scorer], seen[scorer === 0 ? 1 : 0]], scene: bySapuc && isSapucReady() ? 'sapuc' : pickScene() });
    } else setMissed({ scorer });
  }

  useEffect(() => {
    if (!active) return;
    preloadGoalArt();
    if (ownKit) preloadKitArt();
  }, [active, ownKit, scores]);

  useEffect(() => {
    if (missed) onFallback(missed.scorer);
    // Once per goal
  }, [missed]);
}
