import React from 'react';
import { ChevronRight } from 'lucide-react';
import { tr } from '../i18n';
import { Giorgio } from './Giorgio';

interface TutorialInviteProps {
  /** Already done or skipped once: the wording changes, the place doesn't */
  seen: boolean;
  onStart: () => void;
}

/** Banner di Giorgio: porta al tutorial. Nella home solo finché non l'hai visto, poi nella scheda Impara. */
export const TutorialInvite: React.FC<TutorialInviteProps> = ({ seen, onStart }) => (
  <button
    type="button"
    onClick={onStart}
    className="flex min-h-[5.5rem] w-full items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-pu-plum2 to-pu-plum pr-4 pl-2 text-left text-white shadow-[0_10px_24px_rgba(44,33,64,0.28)] transition active:scale-[0.98]"
  >
    <Giorgio variant="head" className="h-20 w-auto shrink-0 self-end" />
    <span className="min-w-0 flex-1 py-2">
      <span className="block text-lg leading-tight font-black">
        {seen ? tr('Rivedi il tutorial', 'Replay the tutorial') : tr('Impara con Giorgio', 'Learn with Giorgio')}
      </span>
      <span className="mt-0.5 block text-xs leading-snug font-bold text-[#d9ccff]">
        {tr('Le regole in tre schede, così parti sicuro', 'The rules in three cards, so you start confident')}
      </span>
    </span>
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-pu-gold text-pu-plum" aria-hidden>
      <ChevronRight className="h-5 w-5" strokeWidth={3} />
    </span>
  </button>
);
