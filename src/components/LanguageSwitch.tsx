import React from 'react';
import { getLang, setLang, tr, type Lang } from '../i18n';

const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: 'it', label: 'IT', name: 'Italiano' },
  { id: 'en', label: 'EN', name: 'English' },
];

export const LanguageSwitch: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    role="group"
    aria-label={tr('Lingua', 'Language')}
    className={`flex gap-1 rounded-xl border border-slate-700 bg-slate-950 p-1 ${className}`}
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
          className={`min-h-8 flex-1 rounded-lg px-2.5 text-xs font-extrabold transition ${
            active ? 'bg-slate-200 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          {label}
        </button>
      );
    })}
  </div>
);
