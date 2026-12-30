import { useSyncExternalStore } from 'react';
import { getLang, subscribeLang, type Lang } from '.';

/** Called once by App: a language change renders the whole tree again. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang);
}
