import React from 'react';
import { motion } from 'framer-motion';
import { ZoomIn } from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS, getOffenseSkillCoefficient } from '../engine/cards';
import type {
  CardTypeId,
  DefenseCardId,
  OffenseCardId,
  RelativeZone,
} from '../engine/types';
import type { TeamConfig } from '../teams';
import { CardArt } from './CardArt';

export type GameCardSize = 'hand' | 'table' | 'compact';

interface GameCardProps {
  cardId: CardTypeId;
  cardUid?: string;
  team: TeamConfig;
  currentRelZone?: RelativeZone;
  playable?: boolean;
  disabled?: boolean;
  selected?: boolean;
  /** @deprecated Prefer `size="compact" | "table" | "hand"` */
  compact?: boolean;
  size?: GameCardSize;
  zoomable?: boolean;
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
  size,
  zoomable = false,
  onClick,
}) => {
  const resolvedSize: GameCardSize = size ?? (compact ? 'compact' : 'hand');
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

  const isClickable = Boolean(onClick && ((playable && !disabled) || zoomable));

  const interactiveClasses = isClickable
    ? playable && !disabled
      ? 'cursor-pointer shadow-xl shadow-black/45 ring-2 ring-amber-400/75 hover:ring-amber-300'
      : 'cursor-zoom-in shadow-2xl shadow-black/50 hover:ring-2 hover:ring-amber-300/80'
    : disabled
      ? 'opacity-40 grayscale-[65%] cursor-not-allowed shadow-md'
      : 'shadow-xl shadow-black/45';

  const selectedClasses = selected ? 'ring-3 ring-amber-400' : '';

  const widthClass =
    resolvedSize === 'table'
      ? 'w-44 sm:w-56 md:w-64'
      : resolvedSize === 'compact'
        ? 'w-36 sm:w-44'
        : 'w-40 sm:w-48';

  const titleText = offDef ? offDef.name : defDef!.name;
  const tooltip = offDef ? offDef.description : defDef!.description;

  const cardBody = (
    <motion.div
      title={tooltip}
      whileHover={isClickable ? { y: resolvedSize === 'table' ? -3 : -8, scale: 1.025 } : undefined}
      whileTap={isClickable ? { scale: 0.97 } : undefined}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border-[3px] ${frameBorder} bg-gradient-to-b from-white via-slate-50 to-slate-100 text-left text-slate-900 transition-all duration-150 ${widthClass} ${interactiveClasses} ${selectedClasses}`}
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

      {/* Edge-to-Edge Dominant 4:3 Action Photo (faces never cropped at top) */}
      <div className="relative">
        <CardArt
          cardId={cardId}
          cardUid={cardUid}
          deck={isOffense ? 'offense' : 'defense'}
          team={team}
          className="aspect-[4/3] w-full border-b border-slate-300"
        />
        {zoomable && (
          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/75 text-white opacity-80 shadow transition group-hover:scale-110 group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      {/* Compact Title + Tactical Footer (keeps photo as hero!) */}
      <div className="flex flex-col gap-1 p-2 sm:p-2.5">
        <div className="truncate text-center text-xs font-black tracking-tight text-slate-900 uppercase sm:text-[13px]">
          {titleText}
        </div>

        {offDef ? (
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
              {offDef.advance === 'end_zone' ? '→ META' : '+1 ZONA'}
            </span>
          </div>
        ) : (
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
        )}
      </div>
    </motion.div>
  );

  if (isClickable) {
    return (
      <button type="button" onClick={onClick} className="text-left focus:outline-none">
        {cardBody}
      </button>
    );
  }

  return cardBody;
};
