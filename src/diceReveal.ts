import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getTargetRelZone, toRelZone } from './engine/engine';
import type { LastRollEvent, PublicPlayerView } from './engine/types';
import { findScorer } from './goal/findScorer';

/** How long the die tumbles before the result is shown. */
const ROLL_MS = 1900;
const GOAL_ROLL_MS = 3000;
/** The verdict of the close-up fades out over the match, which is already going on. */
const VERDICT_MS = 1000;
/** After a goal the disc is seen entering the end zone, before the celebration starts. */
export const GOAL_APPROACH_MS = 1700;
/** The disc crosses the field once the die of the pull has stopped. */
export const PULL_FLIGHT_MS = 1600;

type RollContext = Pick<
  PublicPlayerView,
  'phase' | 'pendingOffenseCard' | 'pendingNeededRoll' | 'discZone' | 'attacker'
>;

/** A throw into the end zone that the die can still make or break. */
export function isGoalAttempt(before: RollContext): boolean {
  return (
    before.phase === 'OFFENSE_ROLL' &&
    !!before.pendingOffenseCard &&
    (before.pendingNeededRoll ?? 7) <= 6 &&
    getTargetRelZone(
      before.pendingOffenseCard.typeId,
      toRelZone(before.discZone, before.attacker),
    ) === 3
  );
}

/** `before` is the match just before the roll. */
export function getRollMs(before: RollContext): number {
  return isGoalAttempt(before) ? GOAL_ROLL_MS : ROLL_MS;
}

export interface RollReveal {
  event: LastRollEvent;
  ms: number;
  goal: boolean;
  /** Rolled by who is looking at this screen */
  mine: boolean;
}

/** A goal just scored: who holds the disc and when. 'wait' is the close-up still covering the table. */
export type GoalApproach = 'wait' | 'fly' | null;

/**
 * Holds the match back while the die tumbles, so that text, score and disc don't give the
 * result away. `latest` can carry more than the view, as long as it changes together with it.
 * `hold` keeps the match where it is while something else fills the screen.
 * With `approachMs`, a goal is not shown at once: the table stays as it was (`approach`) so that
 * the disc can be seen entering the end zone, and only then the score and the celebration follow.
 */
export function useDiceReveal<T extends { view: PublicPlayerView }>(latest: T | null, hold = false, approachMs = 0) {
  const [shown, setShown] = useState<T | null>(latest);
  const [roll, setRoll] = useState<RollReveal | null>(null);
  const [verdict, setVerdict] = useState<RollReveal | null>(null);
  const [approach, setApproach] = useState<GoalApproach>(null);
  const afterRoll = useRef<T | null>(null);
  const afterApproach = useRef<T | null>(null);

  const isGoalStep = useCallback(
    (from: T | null, to: T | null) => approachMs > 0 && !!from && !!to && findScorer(from.view.scores, to.view.scores) !== null,
    [approachMs],
  );

  useLayoutEffect(() => {
    if (!latest || !shown) {
      setShown(latest);
      setRoll(null);
      return;
    }
    if (hold || roll || approach || latest === shown) return;
    const event = latest.view.lastRollEvent;
    const isNew = !!event && event.seq > (shown.view.lastRollEvent?.seq ?? 0);
    const ms = isNew ? getRollMs(shown.view) : 0;
    if (!event || ms === 0) {
      if (isGoalStep(shown, latest)) {
        afterApproach.current = latest;
        setApproach('fly');
      } else setShown(latest);
      return;
    }
    afterRoll.current = latest;
    setVerdict(null);
    setRoll({ event, ms, goal: isGoalAttempt(shown.view), mine: event.roller === shown.view.myIndex });
  }, [latest, shown, roll, hold, approach, isGoalStep]);

  const finishRoll = useCallback(() => {
    if (!roll) return;
    if (roll.goal) setVerdict(roll);
    const next = afterRoll.current;
    if (isGoalStep(shown, next)) {
      afterApproach.current = next;
      setApproach(roll.goal ? 'wait' : 'fly');
    } else setShown(next);
    setRoll(null);
  }, [roll, shown, isGoalStep]);

  useEffect(() => {
    if (!roll) return;
    const timer = window.setTimeout(finishRoll, roll.ms);
    return () => window.clearTimeout(timer);
  }, [roll, finishRoll]);

  useEffect(() => {
    if (!verdict) return;
    const timer = window.setTimeout(() => setVerdict(null), VERDICT_MS);
    return () => window.clearTimeout(timer);
  }, [verdict]);

  useEffect(() => {
    if (!approach) return;
    const timer = window.setTimeout(() => {
      if (approach === 'wait') setApproach('fly');
      else {
        setShown(afterApproach.current);
        setApproach(null);
      }
    }, approach === 'wait' ? VERDICT_MS : approachMs);
    return () => window.clearTimeout(timer);
  }, [approach, approachMs]);

  return {
    shown: latest ? shown : null,
    /** The die is tumbling now */
    roll: latest ? roll : null,
    /** The close-up has just landed */
    verdict: latest ? verdict : null,
    /** The goal is in, the table still shows the throw: the disc is going into the end zone */
    approach: latest ? approach : null,
    finishRoll,
  };
}
