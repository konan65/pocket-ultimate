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

interface GameCardProps {
  cardId: CardTypeId;
  team: TeamConfig;
  currentRelZone?: RelativeZone;
  playable?: boolean;
  disabled?: boolean;
  selected?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

const OFFENSE_CATEGORY_LABEL: Record<string, string> = {
  safe: 'safe throw',
  risky: 'risky throw',
  special: 'special throw',
};

const DEFENSE_CATEGORY_LABEL: Record<string, string> = {
  simple: 'simple defense',
  strong: 'strong defense',
  special: 'special defense',
};

export const GameCard: React.FC<GameCardProps> = ({
  cardId,
  team,
  currentRelZone = 0,
  playable = false,
  disabled = false,
  selected = false,
  compact = false,
  onClick,
}) => {
  const isOffense = cardId in OFFENSE_CARDS;
  const offDef = isOffense ? OFFENSE_CARDS[cardId as OffenseCardId] : null;
  const defDef = !isOffense ? DEFENSE_CARDS[cardId as DefenseCardId] : null;

  const borderColor = isOffense ? 'border-rose-500' : 'border-sky-500';
  const headerColor = isOffense ? 'text-rose-300' : 'text-sky-300';
  const badgeBg = isOffense
    ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
    : 'bg-sky-500/20 text-sky-200 border-sky-500/40';

  const dynamicSc = offDef
    ? getOffenseSkillCoefficient(offDef.id, currentRelZone)
    : null;

  const interactiveClasses =
    playable && !disabled && onClick
      ? 'cursor-pointer hover:-translate-y-1.5 hover:shadow-xl hover:shadow-amber-500/15 ring-1 ring-white/10 hover:ring-amber-400/70'
      : disabled
        ? 'opacity-45 grayscale-[45%] cursor-not-allowed'
        : '';

  const selectedClasses = selected ? 'ring-2 ring-amber-400 -translate-y-1' : '';

  const widthClass = compact ? 'w-32 sm:w-36' : 'w-36 sm:w-44';

  const content = (
    <div
      className={`flex flex-col justify-between rounded-xl border-2 ${borderColor} bg-slate-900 p-2 text-left shadow-lg transition-all duration-150 ${widthClass} ${interactiveClasses} ${selectedClasses}`}
    >
      {/* Top Row: Category + SR */}
      <div className="mb-1 flex items-center justify-between gap-1">
        <span className={`truncate text-[9px] font-bold tracking-wider uppercase ${headerColor}`}>
          {offDef
            ? OFFENSE_CATEGORY_LABEL[offDef.category]
            : DEFENSE_CATEGORY_LABEL[defDef!.category]}
        </span>
        {(offDef?.hasSpecialRule || defDef?.hasSpecialRule) && (
          <span className="shrink-0 rounded-full border border-amber-400/60 bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-extrabold text-amber-300">
            SR
          </span>
        )}
      </div>

      {/* Title */}
      <div className="mb-1.5 flex min-h-[2rem] items-center justify-center rounded bg-slate-950/70 px-1.5 py-1 text-center">
        <span className="text-xs font-extrabold leading-tight tracking-tight text-white uppercase">
          {offDef ? offDef.name : defDef!.name}
        </span>
      </div>

      {/* Art */}
      <CardArt
        cardId={cardId}
        deck={isOffense ? 'offense' : 'defense'}
        team={team}
        className={compact ? 'mb-1.5 h-16 w-full' : 'mb-2 h-20 w-full'}
      />

      {/* Footer stats */}
      {offDef ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px]">
            <span className={`rounded border px-1.5 py-0.5 font-bold ${badgeBg}`}>
              SC:{' '}
              {offDef.scByRelZone
                ? `${dynamicSc} (${offDef.scByRelZone[0]}-${offDef.scByRelZone[1]}-${offDef.scByRelZone[2]})`
                : offDef.sc}
            </span>
            <span className="font-semibold text-slate-300">
              {offDef.advance === 'end_zone' ? '→ End Zone' : '→ +1 zona'}
            </span>
          </div>
          {!compact && (
            <p className="line-clamp-2 text-[9px] leading-snug text-slate-400">
              {offDef.description}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px]">
            <span className={`rounded border px-1.5 py-0.5 font-bold ${badgeBg}`}>
              {defDef!.dc !== null ? `DC: +${defDef!.dc}` : 'Speciale'}
            </span>
            <span className="truncate text-[9px] font-medium text-slate-300">
              {defDef!.effectiveLabel}
            </span>
          </div>
          {!compact && (
            <p className="line-clamp-2 text-[9px] leading-snug text-slate-400">
              {defDef!.description}
            </p>
          )}
        </div>
      )}
    </div>
  );

  if (onClick && playable && !disabled) {
    return (
      <button type="button" onClick={onClick} className="text-left focus:outline-none">
        {content}
      </button>
    );
  }

  return content;
};
