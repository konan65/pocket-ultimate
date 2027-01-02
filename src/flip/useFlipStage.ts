import { useEffect, useState } from 'react';
import type { PublicPlayerView } from '../engine/types';
import { FLIP_CHOSEN_MS, FLIP_MS } from './timing';

/** call: waiting for it. air: discs flying. landed: the winner chooses. chosen: how it starts. */
export type FlipStage = 'call' | 'air' | 'landed' | 'chosen';

/** Where the disc flip at the start of the match is, null when it is over. */
export function useFlipStage(view: PublicPlayerView | null): FlipStage | null {
  const phase = view?.phase;
  const [timed, setTimed] = useState<'air' | 'chosen' | null>(null);
  // Decided while rendering: the table must not show through for a moment
  const [seen, setSeen] = useState(phase);
  if (phase !== seen) {
    setSeen(phase);
    setTimed(
      seen === 'FLIP_CALL' && phase === 'FLIP_CHOICE' ? 'air' : seen === 'FLIP_CHOICE' && phase === 'PULL_ROLL' ? 'chosen' : null,
    );
  }
  useEffect(() => {
    if (!timed) return;
    const timer = window.setTimeout(() => setTimed(null), timed === 'air' ? FLIP_MS : FLIP_CHOSEN_MS);
    return () => window.clearTimeout(timer);
  }, [timed]);

  if (phase === 'FLIP_CALL') return 'call';
  if (timed) return timed;
  return phase === 'FLIP_CHOICE' ? 'landed' : null;
}
