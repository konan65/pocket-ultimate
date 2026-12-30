import React from 'react';
import { tr } from '../i18n';
import { Giorgio } from './Giorgio';

interface TutorialInviteProps {
  /** Already done or skipped once: the wording changes, the place doesn't */
  seen: boolean;
  onStart: () => void;
}

/** Recommended action of the lobby, next to the rules. */
export const TutorialInvite: React.FC<TutorialInviteProps> = ({ seen, onStart }) => (
  <button
    type="button"
    onClick={onStart}
    className="flex min-h-[5.5rem] min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 pr-3 pl-1.5 text-left text-slate-950 transition hover:brightness-105"
  >
    <Giorgio variant="head" className="h-16 w-auto shrink-0 self-end min-[360px]:h-20" />
    <span className="min-w-0 py-1.5">
      <span className="block text-[11px] font-bold min-[360px]:text-xs">{tr('Consigliato', 'Recommended')}</span>
      <span className="block text-base leading-tight font-extrabold min-[360px]:text-xl">
        {seen ? tr('Rivedi il tutorial', 'Replay the tutorial') : tr('Impara con Giorgio', 'Learn with Giorgio')}
      </span>
    </span>
  </button>
);
