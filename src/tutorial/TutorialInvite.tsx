import React from 'react';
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
    className="flex min-h-16 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 pr-3 pl-1.5 text-left text-slate-950 transition hover:brightness-105"
  >
    <Giorgio variant="head" className="h-[3.75rem] w-auto shrink-0 self-end" />
    <span className="min-w-0 py-1.5">
      <span className="block text-[11px] font-bold">Consigliato</span>
      <span className="block text-sm leading-tight font-extrabold min-[360px]:text-base">
        {seen ? 'Rivedi il tutorial' : 'Impara con Giorgio'}
      </span>
    </span>
  </button>
);
