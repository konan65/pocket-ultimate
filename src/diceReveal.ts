import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getTargetRelZone, toRelZone } from './engine/engine';
import type { LastRollEvent, PublicPlayerView } from './engine/types';

/** How long the die tumbles before the result is shown. */
const ROLL_MS = 1900;
const GOAL_ROLL_MS = 3000;
/** The verdict of the close-up fades out over the match, which is already going on. */
const VERDICT_MS = 1000;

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
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 0;
  }
  return isGoalAttempt(before) ? GOAL_ROLL_MS : ROLL_MS;
}

export interface RollReveal {
  event: LastRollEvent;
  ms: number;
  goal: boolean;
}

/**
 * Holds the match back while the die tumbles, so that text, score and disc don't give the
 * result away. `latest` can carry more than the view, as long as it changes together with it.
 */
export function useDiceReveal<T extends { view: PublicPlayerView }>(latest: T | null) {
  const [shown, setShown] = useState<T | null>(latest);
  const [roll, setRoll] = useState<RollReveal | null>(null);
  const [verdict, setVerdict] = useState<RollReveal | null>(null);
  const afterRoll = useRef<T | null>(null);

  useLayoutEffect(() => {
    if (!latest || !shown) {
      setShown(latest);
      setRoll(null);
      return;
    }
    if (roll || latest === shown) return;
    const event = latest.view.lastRollEvent;
    const isNew = !!event && event.seq > (shown.view.lastRollEvent?.seq ?? 0);
    const ms = isNew ? getRollMs(shown.view) : 0;
    if (!event || ms === 0) {
      setShown(latest);
      return;
    }
    afterRoll.current = latest;
    setVerdict(null);
    setRoll({ event, ms, goal: isGoalAttempt(shown.view) });
  }, [latest, shown, roll]);

  const finishRoll = useCallback(() => {
    if (!roll) return;
    if (roll.goal) setVerdict(roll);
    setShown(afterRoll.current);
    setRoll(null);
  }, [roll]);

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

  return {
    shown: latest ? shown : null,
    /** The die is tumbling now */
    roll: latest ? roll : null,
    /** The close-up has just landed */
    verdict: latest ? verdict : null,
    finishRoll,
  };
}
