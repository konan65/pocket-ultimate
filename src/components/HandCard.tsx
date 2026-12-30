import React from 'react';
import { DEFENSE_CARDS, OFFENSE_CARDS, getOffenseSkillCoefficient } from '../engine/cards';
import type {
  CardTypeId,
  DefenseCardId,
  OffenseCardId,
  RelativeZone,
} from '../engine/types';
import type { TeamConfig } from '../teams';
import { CardArt } from './CardArt';

interface HandCardProps {
  cardId: CardTypeId;
  team: TeamConfig;
  relZone: RelativeZone;
  /** Dimmed because the rules forbid it right now (it can still be inspected) */
  blocked?: boolean;
  selected?: boolean;
  onSelect: () => void;
}

/** Short stat shown on the card: "SC 4", "DC +3" or "SR" for special defenses. */
function getCardStat(cardId: CardTypeId, relZone: RelativeZone): string {
  if (cardId in OFFENSE_CARDS) {
    return `SC ${getOffenseSkillCoefficient(cardId as OffenseCardId, relZone)}`;
  }
  const { dc } = DEFENSE_CARDS[cardId as DefenseCardId];
  return dc ? `DC +${dc}` : 'SR';
}

/** Pocket version of GameCard: one fifth of the row, so a full hand fits any phone. */
export const HandCard: React.FC<HandCardProps> = ({
  cardId,
  team,
  relZone,
  blocked = false,
  selected = false,
  onSelect,
}) => {
  const isOffense = cardId in OFFENSE_CARDS;
  const def = isOffense
    ? OFFENSE_CARDS[cardId as OffenseCardId]
    : DEFENSE_CARDS[cardId as DefenseCardId];
  const stat = getCardStat(cardId, relZone);
  const frame = isOffense ? 'border-rose-600' : 'border-blue-600';
  const band = isOffense ? 'bg-rose-600' : 'bg-blue-600';

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${def.name}, ${stat}. ${def.description}`}
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border-2 bg-white text-center shadow-lg transition duration-150 ${
        selected ? '-translate-y-2 border-amber-400 ring-2 ring-amber-400' : frame
      } ${blocked && !selected ? 'opacity-40 grayscale-[65%]' : ''}`}
    >
      <CardArt
        cardId={cardId}
        deck={isOffense ? 'offense' : 'defense'}
        team={team}
        bare
        className="h-[min(3rem+var(--extra)*0.4,8rem)] w-full low:h-9 short:h-9"
      />
      <span className="flex min-h-[2.6rem] w-full flex-1 items-center justify-center px-0.5 py-1 text-[10px] leading-[1.15] font-extrabold text-slate-900 tall:text-[11px] md:text-sm low:min-h-[2.4rem] short:min-h-[2.2rem] short:text-[10px]">
        {def.name}
      </span>
      <span className={`w-full py-0.5 text-[11px] font-extrabold text-white ${band}`}>{stat}</span>
    </button>
  );
};
