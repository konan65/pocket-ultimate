import { useEffect } from 'react';

/**
 * Keeps the screen on while it matters: a phone that locks itself while the opponent is
 * thinking drops the online match.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (over) void next.release();
        else lock = next;
      } catch {
        // Low battery or not allowed: play without
      }
    };
    void request();
    // The browser drops the lock whenever the page is hidden
    document.addEventListener('visibilitychange', request);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [active]);
}
