import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import type { RollReveal } from '../diceReveal';
import { getActingPlayer } from '../engine/engine';
import type { PlayerAction, PublicPlayerView } from '../engine/types';
import { tr } from '../i18n';
import { prefersReducedMotion, useMediaQuery } from '../useMediaQuery';
import { Die3D } from './Die3D';
import type { TeamPair } from './gameText';
import { rollHint, waitingRollKind } from './rollHint';

/** Time to think before the die starts asking to be touched */
const NUDGE_MS = 4000;
/** My result stays in sight for a moment; my opponent's would cover the field, where things happen */
const LANDED_MS = 800;
/** Online the answer can take a moment; after this the die can be touched again */
const RETRY_MS = 2000;

function getRollAction(view: PublicPlayerView): PlayerAction | null {
  const player = view.myIndex;
  if (getActingPlayer(view) !== player) return null;
  switch (view.phase) {
    case 'PULL_ROLL':
      return { type: 'ROLL_PULL', player };
    case 'PULL_6_CATCH_ROLL':
      return { type: 'ROLL_PULL_CATCH', player };
    case 'OFFENSE_ROLL':
      return { type: 'ROLL_OFFENSE_THROW', player };
    default:
      return null;
  }
}

const needs = (needed: number) =>
  needed === 6 ? tr('Serve 6', 'You need a 6') : tr(`Serve ${needed} o più`, `You need ${needed} or more`);

function getGoalOfRoll(view: PublicPlayerView): string {
  if (view.phase === 'PULL_ROLL') return tr('Lancia il Pull', 'Throw the pull');
  if (view.phase === 'PULL_6_CATCH_ROLL') return needs(3);
  const needed = view.pendingNeededRoll ?? 0;
  return needed > 6 ? tr('Dove cade il disco?', 'Where does the disc land?') : needs(needed);
}

/** My die, still, waiting to be touched. */
const WaitingDie: React.FC<{ size: number; title: string; urge: boolean; onRoll: () => void }> = ({
  size,
  title,
  urge,
  onRoll,
}) => {
  const [late, setLate] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched) {
      const timer = window.setTimeout(() => setTouched(false), RETRY_MS);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setLate(true);
      // Android only: iPhones don't let web pages vibrate
      navigator.vibrate?.([70, 50, 70]);
    }, NUDGE_MS);
    return () => window.clearTimeout(timer);
  }, [touched]);

  const nudging = (late || urge) && !touched;
  return (
    <button
      type="button"
      data-die
      disabled={touched}
      onClick={() => {
        setTouched(true);
        onRoll();
      }}
      className={`pointer-events-auto flex items-center gap-5 rounded-2xl border-2 border-amber-400 bg-slate-950/95 py-4 pr-6 pl-5 text-left text-white shadow-2xl active:scale-95 short:gap-3 short:py-2 ${
        nudging ? 'animate-pulse-ring' : ''
      }`}
    >
      {/* With "reduce motion" the die only fades slowly in and out */}
      <MotionConfig reducedMotion="never">
        <motion.span
          key={String(nudging)}
          className={nudging ? 'animate-die-nudge' : 'block'}
          animate={nudging && prefersReducedMotion() ? { opacity: [1, 0.3, 1] } : undefined}
          transition={{ duration: 1.6, repeat: Infinity }}
        >
          <Die3D value={5} size={size} tilted />
        </motion.span>
      </MotionConfig>
      <span>
        <span className="block text-sm font-semibold text-slate-300 desk:text-base">{title}</span>
        <span className="block text-xl leading-tight font-black text-amber-300 desk:text-2xl">
          {tr('Tocca il dado!', 'Tap the die!')}
        </span>
      </span>
    </button>
  );
};

interface DiceSpotProps {
  view: PublicPlayerView;
  teams: TeamPair;
  rolling: RollReveal | null;
  /** The table can't be used or seen right now */
  hidden: boolean;
  /** Ask at once, without waiting (tutorial) */
  urge?: boolean;
  /** Where my opponent's die appears, when something else is at the top of the screen */
  rivalTop?: string;
  onAction: (action: PlayerAction) => void;
}

/** The die: near me when I roll it, at the other end of the screen when my opponent does. */
export const DiceSpot: React.FC<DiceSpotProps> = ({
  view,
  teams,
  rolling,
  hidden,
  urge = false,
  rivalTop,
  onAction,
}) => {
  const short = useMediaQuery('(max-height: 500px)');
  const large = useMediaQuery('(min-width: 1024px) and (min-height: 501px)');
  const size = large ? 92 : short ? 50 : 72;

  const [last, setLast] = useState<RollReveal | null>(rolling);
  if (rolling && rolling !== last) setLast(rolling);
  const landed = !rolling && last !== null;
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!landed) return;
    timer.current = window.setTimeout(() => setLast(null), LANDED_MS);
    return () => window.clearTimeout(timer.current);
  }, [landed]);

  const gone = landed && !last.mine;
  // A roll for the goal has the whole screen for itself
  const roll = last && !last.goal && !gone ? last : null;
  const action = rolling ? null : getRollAction(view);
  if (hidden || (!roll && !action)) return null;

  const mine = roll ? roll.mine : true;
  const { event } = roll ?? {};
  // The rules that hang on the number: shown while the die waits and while it rolls, not once it has landed
  const kind = roll ? (landed ? null : roll.event.kind) : waitingRollKind(view.phase);
  const hint = kind && (
    <p className="max-w-[min(26rem,92vw)] rounded-xl bg-slate-950/90 px-3 py-1.5 text-center text-xs leading-snug font-semibold text-slate-200 short:text-[11px] desk:text-sm">
      {rollHint(kind)}
    </p>
  );
  const success = event?.success;
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center gap-2 px-3 ${
        mine
          ? 'bottom-[max(1rem,env(safe-area-inset-bottom))] tall:bottom-10 short:bottom-2'
          : 'top-[calc(env(safe-area-inset-top)+4rem)] short:top-12'
      }`}
      style={mine ? undefined : { top: rivalTop }}
    >
      {mine && hint}
      {roll && event ? (
        <motion.div
          key={event.seq}
          data-roll={mine ? 'mine' : 'opponent'}
          initial={{ opacity: mine ? 1 : 0 }}
          animate={{ opacity: 1 }}
          className={`flex items-center gap-5 rounded-2xl border-2 bg-slate-950/95 py-4 pr-6 pl-5 text-white shadow-2xl short:gap-3 short:py-2 ${
            !landed || success === undefined
              ? 'border-slate-500'
              : success
                ? 'border-emerald-400'
                : 'border-rose-500'
          }`}
        >
          <motion.div
            animate={landed ? { y: 0 } : { y: [0, -26, 0, -12, 0], scale: [1, 1.15, 1, 1.05, 1] }}
            transition={{ duration: landed ? 0 : roll.ms / 1000 }}
          >
            <Die3D
              value={event.value}
              size={size}
              rollMs={roll.ms}
              landed={landed}
              highlight={!landed || success === undefined ? 'neutral' : success ? 'success' : 'fail'}
            />
          </motion.div>
          <span className="max-w-44">
            <span className="block truncate text-sm font-semibold text-slate-300 desk:text-base">
              {teams[event.roller].name}
            </span>
            <span className="block text-xl leading-tight font-black desk:text-2xl">
              {landed
                ? event.value
                : event.needed && event.needed <= 6
                  ? event.needed === 6
                    ? tr('Serve 6', 'Needs a 6')
                    : tr(`Serve ${event.needed} o più`, `Needs ${event.needed} or more`)
                  : event.kind === 'pull'
                    ? 'Pull'
                    : tr('Il dado rotola', 'Rolling')}
            </span>
          </span>
        </motion.div>
      ) : (
        action && (
          <WaitingDie
            key={`${view.phase}${view.log[0]?.id ?? 0}`}
            size={size}
            title={getGoalOfRoll(view)}
            urge={urge}
            onRoll={() => onAction(action)}
          />
        )
      )}
      {!mine && hint}
    </div>
  );
};
