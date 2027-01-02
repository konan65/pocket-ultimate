import React from 'react';
import { motion } from 'framer-motion';
import { tr } from '../i18n';
import type { RollReveal } from '../diceReveal';
import type { TeamConfig } from '../teams';
import { useMediaQuery } from '../useMediaQuery';
import { Die3D } from './Die3D';

interface GoalRollCloseUpProps {
  roll: RollReveal;
  /** The die has stopped: show the verdict and let the match go on underneath */
  landed: boolean;
  team: TeamConfig;
  onSkip: () => void;
}

/** The roll that decides a goal takes the whole screen. */
export const GoalRollCloseUp: React.FC<GoalRollCloseUpProps> = ({
  roll: { event, ms, mine },
  landed,
  team,
  onSkip,
}) => {
  const short = useMediaQuery('(max-height: 500px)');
  const large = useMediaQuery('(min-width: 1024px) and (min-height: 501px)');
  const needed = event.needed ?? 1;
  const success = event.success === true;

  return (
    <motion.div
      onClick={landed ? undefined : onSkip}
      initial={{ opacity: 0 }}
      animate={landed ? { opacity: [1, 1, 0] } : { opacity: 1 }}
      transition={landed ? { duration: 1, times: [0, 0.65, 1] } : { duration: 0.15 }}
      className={`fixed inset-0 z-[60] flex items-center gap-6 overflow-hidden bg-slate-950/90 px-4 text-center text-white short:justify-center short:gap-2 ${
        mine ? 'flex-col justify-end pb-[9vh] short:pb-0' : 'flex-col justify-start pt-[9vh] short:pt-0'
      } ${
        landed ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      <div aria-live="polite">
        <p className="text-base font-bold text-slate-200 desk:text-xl">{team.name}</p>
        <p
          className={`text-3xl leading-tight font-black min-[360px]:text-4xl desk:text-6xl short:text-2xl ${
            landed ? (success ? 'text-amber-300' : 'text-rose-400') : ''
          }`}
        >
          {landed
            ? success
              ? tr('META!', 'GOAL!')
              : tr('Niente meta!', 'No goal!')
            : tr('Si gioca la meta!', 'Going for the goal!')}
        </p>
        {landed && !success && event.value === 1 && (
          <p className="mt-1 text-base font-bold text-slate-200 desk:text-xl">
            {tr('Handblock: il disco passa alla difesa dove sei', 'Handblock: the defense gets the disc where you stand')}
          </p>
        )}
      </div>

      <div>
        <p className="mb-2 text-base font-bold desk:text-xl">
          {needed === 6 ? tr('Serve 6', 'Needs a 6') : tr(`Serve ${needed} o più`, `Needs ${needed} or more`)}
        </p>
        <div className="flex justify-center gap-1.5" aria-hidden>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <span
              key={n}
              className={`flex h-9 w-9 items-center justify-center rounded-lg text-base font-black desk:h-12 desk:w-12 desk:text-xl ${
                n >= needed ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-300'
              } ${landed ? (n === event.value ? 'scale-125 ring-4 ring-white' : 'opacity-40') : ''}`}
            >
              {n}
            </span>
          ))}
        </div>
        {!landed && (
          <p className="mx-auto mt-3 max-w-xs text-sm font-semibold text-slate-300 desk:text-base">
            {tr('Con 1 il lancio è sempre bloccato: niente meta, il disco passa alla difesa dove sei', 'A 1 always blocks the throw: no goal, the defense gets the disc where you stand')}
          </p>
        )}
      </div>

      <motion.div
        // Comes towards the viewer while it tumbles, then lands
        initial={{ scale: 0.35 }}
        animate={{ scale: [0.35, 1.15, 1.15, 1] }}
        transition={{ duration: ms / 1000, times: [0, 0.35, 0.8, 1] }}
        className={`my-8 short:my-4 ${mine ? '' : '-order-1'}`}
      >
        <Die3D
          value={event.value}
          size={large ? 190 : short ? 84 : 140}
          rollMs={ms}
          landed={landed}
          highlight={landed ? (success ? 'success' : 'fail') : 'neutral'}
        />
      </motion.div>
    </motion.div>
  );
};
