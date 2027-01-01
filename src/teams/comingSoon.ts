/**
 * Teams in the list but not playable yet: shown blacked out, without name or logo.
 * Put a team id here to hide it, take it out to release it.
 */
const COMING_SOON = new Set<string>([]);

/** Opening the game once with ?sblocca=stasera makes them playable on that device. */
const UNLOCK_VALUE = 'stasera';
const STORAGE_KEY = 'pocket-ultimate-sblocca';

function readUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  const asked = new URLSearchParams(window.location.search).get('sblocca') === UNLOCK_VALUE;
  try {
    if (asked) window.localStorage.setItem(STORAGE_KEY, UNLOCK_VALUE);
    return asked || window.localStorage.getItem(STORAGE_KEY) === UNLOCK_VALUE;
  } catch {
    return asked;
  }
}
const unlocked = readUnlocked();

export const isComingSoon = (teamId: string): boolean => !unlocked && COMING_SOON.has(teamId);
