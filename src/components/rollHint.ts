import { tr } from '../i18n';
import type { LastRollEvent, PublicPlayerView } from '../engine/types';

export type RollKind = LastRollEvent['kind'];

/** Which die the match is waiting for, if any */
export function waitingRollKind(phase: PublicPlayerView['phase']): RollKind | null {
  if (phase === 'PULL_ROLL') return 'pull';
  if (phase === 'PULL_6_CATCH_ROLL') return 'pull_catch';
  if (phase === 'OFFENSE_ROLL') return 'throw';
  return null;
}

/** What each number of the die means here: the rules that nobody remembers while the die is rolling. */
export function rollHint(kind: RollKind): string {
  if (kind === 'throw') {
    return tr(
      'Con 1 il lancio è sempre bloccato: il disco passa alla difesa dove sei. Sotto il numero richiesto cade nella zona di arrivo.',
      'A 1 always blocks the throw: the defense gets the disc where you stand. Below the number needed, it drops in the landing zone.',
    );
  }
  if (kind === 'pull') {
    return tr(
      '1: attacco a un passo dalla meta · 2: dalla sua metà campo · 3-5: dalla sua End Zone · 6: Pull perfetto',
      '1: offense one step from the goal · 2: from its own half · 3-5: from its own end zone · 6: perfect pull',
    );
  }
  return tr(
    '1 o 2: il disco cade e va alla difesa, a un passo dalla meta · 3 o più: preso',
    '1 or 2: the disc drops and the defense gets it one step from the goal · 3 or more: caught',
  );
}
