import React from 'react';
import { GraduationCap } from 'lucide-react';

interface TutorialInviteProps {
  /** Already done or skipped: a discreet link is enough */
  seen: boolean;
  onStart: () => void;
}

export const TutorialInvite: React.FC<TutorialInviteProps> = ({ seen, onStart }) => (
  <div className="mx-auto max-w-3xl px-4 pt-4">
    {seen ? (
      <button
        type="button"
        onClick={onStart}
        className="mx-auto flex h-11 items-center gap-2 px-3 text-sm font-semibold text-slate-300 hover:text-white"
      >
        <GraduationCap className="h-5 w-5 text-amber-300" />
        Rivedi il tutorial
      </button>
    ) : (
      <button
        type="button"
        onClick={onStart}
        className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 p-3.5 text-left text-slate-950 transition hover:brightness-105"
      >
        <GraduationCap className="h-8 w-8 shrink-0" />
        <span>
          <span className="block text-base font-extrabold">Prima volta? Impara giocando</span>
          <span className="block text-sm">Un punto guidato, dura circa un minuto</span>
        </span>
      </button>
    )}
  </div>
);
