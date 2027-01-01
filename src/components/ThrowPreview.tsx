import React from 'react';
import { motion } from 'framer-motion';
import { Flame } from 'lucide-react';
import { tr } from '../i18n';
import { OFFENSE_CARDS, isSapuc } from '../engine/cards';
import { fromRelZone, getTargetRelZone, toRelZone } from '../engine/engine';
import type { OffenseCardId, PublicPlayerView } from '../engine/types';
import { ZONE_SPAN, ZONE_X_PERCENT } from './FieldBoard';
import { describeThrow } from './gameText';

interface ThrowPreviewProps {
  view: PublicPlayerView;
  throwId: OffenseCardId;
  throwUid?: string;
}

const LAUNCH_ZONES = [0, 1, 2] as const;

/** Drawn on the field: where the throw goes, what it takes and what a mistake costs. */
export const ThrowPreview: React.FC<ThrowPreviewProps> = ({ view, throwId, throwUid }) => {
  const card = OFFENSE_CARDS[throwId];
  const relZone = toRelZone(view.discZone, view.attacker);
  const targetRel = getTargetRelZone(throwId, relZone);
  const from = ZONE_X_PERCENT[view.discZone];
  const to = ZONE_X_PERCENT[fromRelZone(targetRel, view.attacker)];
  const y = view.trapped ? 78 : 50;
  const tip = to > from ? -4 : 4;
  const { title, needs, miss } = describeThrow(view, throwId, throwUid);

  return (
    <div className="pointer-events-none absolute inset-[3px] overflow-hidden rounded-md">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <motion.path
          key={`${throwId}-${view.discZone}`}
          d={`M ${from} ${y} L ${to} 50 M ${to + tip} 38 L ${to} 50 L ${to + tip} 62`}
          fill="none"
          stroke="#fcd34d"
          strokeWidth={card.isHuck ? 7 : 4}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          initial={{ opacity: 0 }}
          animate={{ opacity: card.isHuck ? [0.45, 1, 0.45] : 0.8 }}
          transition={card.isHuck ? { duration: 1.1, repeat: Infinity } : { duration: 0.2 }}
        />
      </svg>

      <div
        role="status"
        className={`absolute inset-x-0 top-0 z-[15] px-2 py-1 text-center leading-tight desk:py-3 ${
          card.isHuck ? 'bg-amber-400 text-slate-950' : 'bg-slate-950/85 text-white'
        }`}
      >
        <p className="flex items-center justify-center gap-1 text-sm font-black desk:text-2xl">
          {card.isHuck && <Flame className="h-4 w-4 shrink-0 desk:h-7 desk:w-7" />}
          {title}
        </p>
        <p className="text-xs font-bold desk:mt-1 desk:text-lg">{needs}</p>
        {miss && (
          <p className="text-[11px] font-semibold low:hidden short:hidden desk:mt-0.5 desk:text-base">
            {miss}
          </p>
        )}
      </div>

      {card.scByRelZone &&
        !isSapuc(throwUid) &&
        LAUNCH_ZONES.map((zone) => (
          <span
            key={zone}
            className="absolute bottom-1 z-[15] flex justify-center desk:bottom-3"
            style={ZONE_SPAN[fromRelZone(zone, view.attacker)]}
          >
            <span
              className={`rounded px-1 text-[11px] font-black whitespace-nowrap desk:px-3 desk:py-1 desk:text-lg ${
                zone === relZone
                  ? 'bg-amber-400 text-slate-950 ring-2 ring-white'
                  : 'bg-slate-950/80 text-slate-200'
              }`}
            >
              {card.scByRelZone![zone] === 6
                ? '6'
                : tr(`${card.scByRelZone![zone]} o più`, `${card.scByRelZone![zone]}+`)}
            </span>
          </span>
        ))}
    </div>
  );
};
