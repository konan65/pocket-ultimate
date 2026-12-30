const KEY = 'pocket-ultimate-tutorial-seen';

export function isTutorialSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Storage blocked: the invitation simply shows again next time
  }
}
