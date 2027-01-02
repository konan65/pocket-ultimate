import React from 'react';
import { CardArt } from '../components/CardArt';
import { getCardLabel, type SelectedCard } from '../components/gameText';
import { getCardName, isSapuc } from '../engine/cards';
import type { PublicPlayerView } from '../engine/types';
import { Dices } from 'lucide-react';
import type { TeamConfig } from '../teams';

/** Title on the left, the part that stays in sight when the cards are fanned out. */
export const CardFace: React.FC<{
  view: PublicPlayerView;
  item: SelectedCard;
  team: TeamConfig;
  /** The number at the bottom is about the next move: cards already on the table have none */
  showLabel?: boolean;
}> = ({ view, item, team, showLabel = true }) => {
  const { typeId, uid } = item.card;
  const sapuc = isSapuc(uid);
  const label = getCardLabel(view, item);
  const band = sapuc
    ? 'bg-[#13213d] text-amber-300'
    : label.useless
      ? 'bg-slate-500'
      : item.deck === 'offense'
        ? 'bg-[#d9173c]'
        : 'bg-[#1d4fc4]';
  return (
    <>
      <span className="flex h-[calc(27*var(--u))] shrink-0 items-center px-[calc(5*var(--u))] text-[max(10px,calc(13*var(--u)))] leading-[0.95]">
        <span className="max-w-[calc(66*var(--u))]">{getCardName(typeId, uid)}</span>
      </span>
      <CardArt cardId={typeId} cardUid={uid} deck={item.deck} team={team} showBadges={false} className="min-h-0 w-full flex-1" />
      {showLabel && (
        <span className={`flex h-[calc(23*var(--u))] shrink-0 items-center px-[calc(6*var(--u))] text-[max(10px,calc(13*var(--u)))] whitespace-nowrap text-white ${band}`}>
          {label.die && <Dices className="mr-1 h-[1.1em] w-[1.1em]" />}
          {label.text}
        </span>
      )}
    </>
  );
};
