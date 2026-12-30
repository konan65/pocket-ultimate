import React from 'react';
import { motion } from 'framer-motion';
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
  cardUid?: string;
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
  simple: 'simple D',
  strong: 'strong D',
  special: 'special call',
};

export const GameCard: React.FC<GameCardProps> = ({
  cardId,
  cardUid,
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

  const frameBorder = isOffense ? 'border-rose-600' : 'border-blue-600';
  const topBandBg = isOffense ? 'bg-rose-600' : 'bg-blue-600';
  const statPillClass = isOffense
    ? 'bg-rose-100 text-rose-900 border-rose-300'
    : 'bg-blue-100 text-blue-900 border-blue-300';

  const dynamicSc = offDef
    ? getOffenseSkillCoefficient(offDef.id, currentRelZone)
    : null;

  const interactiveClasses =
    playable && !disabled && onClick
      ? 'cursor-pointer shadow-xl shadow-black/45 ring-2 ring-amber-400/75 hover:ring-amber-300'
      : disabled
        ? 'opacity-40 grayscale-[65%] cursor-not-allowed shadow-md'
        : 'shadow-xl shadow-black/40';

  const selectedClasses = selected ? 'ring-3 ring-amber-400' : '';
  const widthClass = compact ? 'w-36 sm:w-44' : 'w-40 sm:w-48';

  const cardBody = (
    <motion.div
      whileHover={playable && !disabled ? { y: -9, scale: 1.03 } : undefined}
      whileTap={playable && !disabled ? { scale: 0.96 } : undefined}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      className={`flex flex-col overflow-hidden rounded-2xl border-[3px] ${frameBorder} bg-gradient-to-b from-white via-slate-50 to-slate-100 text-left text-slate-900 transition-all duration-150 ${widthClass} ${interactiveClasses} ${selectedClasses}`}
    >
      {/* Top Colored Band: Category + SR */}
      <div
        className={`flex items-center justify-between gap-1 px-2.5 py-1 ${topBandBg}`}
      >
        <span className="truncate text-[9px] font-black tracking-wider text-white uppercase">
          {offDef
            ? OFFENSE_CATEGORY_LABEL[offDef.category]
            : DEFENSE_CATEGORY_LABEL[defDef!.category]}
        </span>
        {(offDef?.hasSpecialRule || defDef?.hasSpecialRule) && (
          <span className="shrink-0 rounded-full bg-amber-300 px-1.5 py-0.5 text-[8px] font-black text-slate-950 shadow-sm">
            SR
          </span>
        )}
      </div>

      {/* Main Ivory Card Interior */}
      <div className="flex flex-1 flex-col justify-between p-2 sm:p-2.5">
        {/* Card Title */}
        <div className="mb-1.5 flex min-h-[2rem] items-center justify-center text-center">
          <span className="text-xs font-black leading-tight tracking-tight text-slate-900 uppercase sm:text-[13px]">
            {offDef ? offDef.name : defDef!.name}
          </span>
        </div>

        {/* Dominant 4:3 Action Photo */}
        <CardArt
          cardId={cardId}
          cardUid={cardUid}
          deck={isOffense ? 'offense' : 'defense'}
          team={team}
          className="mb-2 aspect-[4/3] w-full"
        />

        {/* Tactical Footer */}
        {offDef ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10px]">
              <span
                className={`rounded-md border px-1.5 py-0.5 font-black ${statPillClass}`}
              >
                SC{' '}
                {offDef.scByRelZone
                  ? `${dynamicSc} (${offDef.scByRelZone[0]}·${offDef.scByRelZone[1]}·${offDef.scByRelZone[2]})`
                  : offDef.sc}
              </span>
              <span className="font-extrabold text-slate-700">
                {offDef.advance === 'end_zone' ? '→ END ZONE' : '+1 ZONA'}
              </span>
            </div>
            {!compact && (
              <p className="line-clamp-2 text-[9px] font-medium leading-snug text-slate-600">
                {offDef.description}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10px]">
              <span
                className={`rounded-md border px-1.5 py-0.5 font-black ${statPillClass}`}
              >
                {defDef!.dc !== null ? `DC +${defDef!.dc}` : 'SPECIALE'}
              </span>
              <span className="truncate text-[9px] font-bold text-slate-700">
                {defDef!.effectiveLabel}
              </span>
            </div>
            {!compact && (
              <p className="line-clamp-2 text-[9px] font-medium leading-snug text-slate-600">
                {defDef!.description}
              </p>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );

  if (onClick && playable && !disabled) {
    return (
      <button type="button" onClick={onClick} className="text-left focus:outline-none">
        {cardBody}
      </button>
    );
  }

  return cardBody;
};
