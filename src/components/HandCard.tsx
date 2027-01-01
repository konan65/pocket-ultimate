import React from 'react';
import { tr } from '../i18n';
import { Dices } from 'lucide-react';
import { OFFENSE_CARDS, getCardName, isSapuc } from '../engine/cards';
import type { CardTypeId } from '../engine/types';
import type { TeamConfig } from '../teams';
import { CardArt } from './CardArt';
import type { CardLabel } from './gameText';

interface HandCardProps {
  cardId: CardTypeId;
  cardUid?: string;
  team: TeamConfig;
  label: CardLabel;
  /** Dimmed because the rules forbid it right now (it can still be inspected) */
  blocked?: boolean;
  selected?: boolean;
  /** Pulses to say "touch me" (tutorial) */
  highlighted?: boolean;
  /** What to do with the highlighted card, written on it */
  hint?: string;
  onSelect: () => void;
  onHover: (inside: boolean) => void;
}

/** Pocket version of GameCard: one fifth of the row, so a full hand fits any phone. */
export const HandCard: React.FC<HandCardProps> = ({
  cardId,
  cardUid,
  team,
  label,
  blocked = false,
  selected = false,
  highlighted = false,
  hint,
  onSelect,
  onHover,
}) => {
  const isOffense = cardId in OFFENSE_CARDS;
  const cardName = getCardName(cardId, cardUid);
  const sapuc = isSapuc(cardUid);
  const frame = sapuc ? 'border-amber-300' : isOffense ? 'border-rose-600' : 'border-blue-600';
  const band = sapuc ? 'bg-slate-950 text-amber-300!' : label.useless ? 'bg-slate-600' : isOffense ? 'bg-rose-600' : 'bg-blue-600';

  return (
    <button
      type="button"
      onClick={onSelect}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={() => onHover(false)}
      aria-pressed={selected}
      aria-label={`${cardName}: ${label.die ? tr('dado ', 'die ') : ''}${label.text}`}
      className={`relative flex min-w-0 flex-col overflow-hidden rounded-xl border-2 ${sapuc ? 'sapuc-frame' : 'bg-white'} desk:hover:ring-2 desk:hover:ring-amber-300 text-center shadow-lg transition duration-150 ${
        selected ? '-translate-y-2 border-amber-400 ring-2 ring-amber-400' : frame
      } ${highlighted ? 'animate-pulse-ring' : ''} ${blocked && !selected ? 'opacity-40 grayscale-[65%]' : ''}`}
    >
      {highlighted && hint && (
        <span className="absolute inset-x-0 top-0 z-10 bg-amber-300 py-0.5 text-[11px] font-black text-slate-950 desk:text-sm">
          {hint}
        </span>
      )}
      <CardArt
        cardId={cardId}
        cardUid={cardUid}
        deck={isOffense ? 'offense' : 'defense'}
        team={team}
        showBadges={false}
        className="h-[min(3rem+var(--extra)*0.4,8rem)] w-full desk:h-[clamp(5rem,calc((100dvh-340px)*0.38),15rem)] low:h-9 short:h-9"
      />
      <span className={`flex min-h-[2.6rem] desk:min-h-9 desk:text-base w-full flex-1 items-center justify-center px-0.5 py-1 text-[10px] leading-[1.15] font-extrabold text-slate-900 tall:text-[11px] ${sapuc ? 'uppercase tracking-wide' : ''} md:text-sm low:min-h-[2.4rem] short:min-h-[2.2rem] short:text-[10px]`}>
        {cardName}
      </span>
      <span
        className={`flex w-full items-center justify-center gap-1 py-0.5 font-extrabold whitespace-nowrap text-white ${band} ${
          // The longest words still have to fit a fifth of a 320 px screen
          label.text.length > 9
            ? 'text-[9px] tracking-tight min-[360px]:text-[10px] short:text-[9px]'
            : 'text-[10px] min-[360px]:text-[11px] short:text-[10px]'
        } leading-5 md:text-sm short:leading-4`}
      >
        {label.die && <Dices className={`h-3 w-3 shrink-0 md:h-3.5 md:w-3.5 ${label.text.length > 7 ? 'max-md:hidden' : ''}`} />}
        {label.text}
      </span>
    </button>
  );
};
