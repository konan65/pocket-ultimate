import React from 'react';
import { getLang, setLang, tr, type Lang } from '../i18n';

const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: 'it', label: 'IT', name: 'Italiano' },
  { id: 'en', label: 'EN', name: 'English' },
];

export const LanguageSwitch: React.FC<{ className?: string; light?: boolean }> = ({ className = '', light = false }) => (
  <div
    role="group"
    aria-label={tr('Lingua', 'Language')}
    className={`flex gap-1 p-1 ${light ? 'rounded-full bg-pu-tint' : 'rounded-xl border border-slate-700 bg-slate-950'} ${className}`}
  >
    {LANGS.map(({ id, label, name }) => {
      const active = getLang() === id;
      return (
        <button
          key={id}
          type="button"
          lang={id}
          aria-pressed={active}
          aria-label={name}
          title={name}
          onClick={() => setLang(id)}
          className={
            light
              ? `min-h-11 flex-1 rounded-full px-3 text-sm font-extrabold transition ${active ? 'bg-white text-pu-pur shadow' : 'text-pu-mut'}`
              : `min-h-8 flex-1 rounded-lg px-2.5 text-xs font-extrabold transition ${active ? 'bg-slate-200 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`
          }
        >
          {label}
        </button>
      );
    })}
  </div>
);
