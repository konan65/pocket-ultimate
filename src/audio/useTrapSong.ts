import { useEffect, useRef } from 'react';
import { otherPlayer } from '../engine/engine';
import type { PublicPlayerView } from '../engine/types';
import { soundEffects } from '../utils/sound';
import gremlinsSong from './gremlins.mp3';

/**
 * What everybody hears when a team plays Sideline Trap. Gremlins: "toolbox grem", their own
 * song, 16 bars from 0:50.4 (156 bpm), cut to loop in time.
 */
const TRAP_SONGS: Record<string, string> = { gremlins: gremlinsSong };

/** Eight bars, whatever happens on the table meanwhile. Then it fades out. */
const SONG_MS = 12_300;

/** The Sideline Trap on the table and who played it: the same uid until another throw starts. */
function getTrap(view: PublicPlayerView | null): { uid: string; player: 0 | 1 } | null {
  if (!view) return null;
  if (view.pendingOffenseCard) {
    const card = view.pendingDefenseCard;
    return card?.typeId === 'sideline_trap' ? { uid: card.uid, player: view.defender } : null;
  }
  // Without a roll the card is resolved at once: it is only seen here
  const last = view.lastClash;
  return last?.defenseCard === 'sideline_trap'
    ? { uid: last.defenseUid ?? 'trap', player: otherPlayer(last.attacker) }
    : null;
}

export function useTrapSong(
  view: PublicPlayerView | null,
  teamIds: readonly [string, string],
  muted: boolean,
): void {
  const inMatch = view !== null;
  const trap = getTrap(view);
  const song = trap ? TRAP_SONGS[teamIds[trap.player]] : undefined;
  const played = trap && song ? trap.uid : null;
  const playing = useRef<{ end: (tail: number) => void; timer: number } | null>(null);
  // A match found already going on, after a reload, doesn't start with an old card
  const wasInMatch = useRef(false);

  const stop = () => {
    if (!playing.current) return;
    window.clearTimeout(playing.current.timer);
    playing.current.end(0);
    playing.current = null;
  };

  useEffect(() => {
    const fresh = wasInMatch.current;
    wasInMatch.current = inMatch;
    if (!inMatch) stop();
    if (!played || !song || !fresh || muted) return;
    // Another trap while it plays: the song goes on for longer
    if (playing.current) window.clearTimeout(playing.current.timer);
    playing.current = {
      end: playing.current?.end ?? soundEffects.playSong(song),
      timer: window.setTimeout(stop, SONG_MS),
    };
    // Muting is handled by the sound itself, and must not play the card again
  }, [inMatch, played]);

  // Ready before the first trap, so that it starts with the card
  const expected = inMatch ? teamIds.map((id) => TRAP_SONGS[id]).find(Boolean) : undefined;
  useEffect(() => {
    if (expected) fetch(expected).catch(() => {});
  }, [expected]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      stop();
    };
  }, []);
}
