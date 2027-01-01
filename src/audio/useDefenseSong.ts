import { useEffect, useLayoutEffect, useRef } from 'react';
import type { PublicPlayerView } from '../engine/types';
import { soundEffects } from '../utils/sound';
import gremlinsSong from './gremlins.mp3';

/**
 * What a team hears while it defends. Gremlins: "toolbox grem", their own song, 16 bars from
 * 0:50.4 (156 bpm), cut to loop in time.
 */
const DEFENSE_SONGS: Record<string, string> = { gremlins: gremlinsSong };

/** Seconds of music left after a goal, before it fades out */
const AFTER_GOAL = 4;

/** The song of the team in defense, until the disc changes hands or someone scores. */
export function useDefenseSong(
  view: PublicPlayerView | null,
  teamIds: readonly [string, string],
  muted: boolean,
): void {
  const inPlay =
    view?.phase === 'OFFENSE_PLAY' || view?.phase === 'DEFENSE_PLAY' || view?.phase === 'OFFENSE_ROLL';
  const song = (view && inPlay && !muted && DEFENSE_SONGS[teamIds[view.defender]]) || null;
  const points = view ? view.scores[0] + view.scores[1] : 0;
  const latestPoints = useRef(points);
  // Before the song ends, to know whether a goal ended it
  useLayoutEffect(() => {
    latestPoints.current = points;
  });

  useEffect(() => {
    if (!song) return;
    const startPoints = latestPoints.current;
    let end: ((tail: number) => void) | null = soundEffects.playSong(song);
    const onHide = () => {
      if (!document.hidden) return;
      end?.(0);
      end = null;
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      end?.(latestPoints.current > startPoints ? AFTER_GOAL : 0);
    };
  }, [song]);
}
