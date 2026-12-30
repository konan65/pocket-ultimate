/**
 * Two languages, written side by side where they are used:
 *   tr('Regolamento', 'Rules')
 * Nothing here depends on React, so the engine and the network code can use it too.
 */
export type Lang = 'it' | 'en';

/** A message carried in both languages: online, each player reads their own. */
export interface Text {
  it: string;
  en: string;
}

const KEY = 'pocket-ultimate-lang';
const listeners = new Set<() => void>();

function initialLang(): Lang {
  if (typeof window === 'undefined') return 'it';
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'it' || stored === 'en') return stored;
  } catch {
    // Storage blocked: fall back to the browser language
  }
  return navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
}

let current: Lang = initialLang();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // The choice simply lasts until the page is closed
  }
  listeners.forEach((notify) => notify());
}

export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Text in the current language. */
export function tr(it: string, en: string): string {
  return current === 'it' ? it : en;
}

export function text(it: string, en: string): Text {
  return { it, en };
}

/** Reads a two-language message. Plain strings come from opponents on an older version. */
export function pick(value: Text | string): string {
  return typeof value === 'string' ? value : value[current];
}
