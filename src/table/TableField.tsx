import React, { useEffect, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { PULL_FLIGHT_MS } from '../diceReveal';
import { toRelZone } from '../engine/engine';
import type { FieldZone, PlayerIndex, PublicPlayerView, RelativeZone } from '../engine/types';
import type { TeamPair } from '../components/gameText';
import { tr } from '../i18n';
import type { TeamConfig } from '../teams';
import { prefersReducedMotion } from '../useMediaQuery';
import { soundEffects } from '../utils/sound';

/** From my end zone, at the bottom, to my opponent's: nearer zones look deeper. */
const ZONES: Record<RelativeZone, { top: number; bottom: number; disc: number }> = {
  0: { top: 80, bottom: 100, disc: 90 },
  1: { top: 47, bottom: 80, disc: 62 },
  2: { top: 16, bottom: 47, disc: 33 },
  3: { top: 0, bottom: 16, disc: 8 },
};
const OUTLINE = 'M9 0 H91 Q94.6 0 94.8 3 L100 96.5 Q100 100 96 100 H4 Q0 100 0 96.5 L5.2 3 Q5.4 0 9 0 Z';
/** The lane of the disc, left of the cards */
const laneX = (y: number) => 19 - y * 0.03;

interface TableFieldProps {
  view: PublicPlayerView;
  teams: TeamPair;
  /** Where the throw on the table, or the one I'm choosing, would land */
  target: FieldZone | null;
}

export const TableField: React.FC<TableFieldProps> = ({ view, teams, target }) => {
  const me = view.myIndex;
  const pulling = view.phase === 'PULL_ROLL';
  const mineToScore = view.attacker === me;
  const goal: RelativeZone = mineToScore ? 3 : 0;
  // The defense pulls from the end zone it defends
  const zone = pulling ? goal : toRelZone(view.discZone, me);
  const trapped = view.trapped && !pulling;

  const [wasPulling, setWasPulling] = useState(pulling);
  const [flying, setFlying] = useState(false);
  if (pulling !== wasPulling) {
    setWasPulling(pulling);
    setFlying(!pulling);
  }
  useEffect(() => {
    if (!flying) return;
    soundEffects.pullFlight(PULL_FLIGHT_MS - 250);
    const timer = window.setTimeout(() => setFlying(false), PULL_FLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [flying]);

  const other: PlayerIndex = view.attacker === 0 ? 1 : 0;
  const discTeam = teams[pulling || flying ? other : view.attacker];
  const y = ZONES[zone].disc;
  const x = trapped ? 7 : laneX(y);
  const targetRel = target === null ? null : toRelZone(target, me);
  const aim = targetRel === null ? null : ZONES[targetRel].disc;
  const up = aim !== null && aim < y;
  const label = 'absolute z-[1] rounded-full px-[calc(8*var(--u))] py-[calc(2*var(--u))] text-[max(10px,calc(12*var(--u)))] whitespace-nowrap';

  return (
    <div
      role="img"
      aria-label={tr(
        `Campo: disco a ${teams[view.attacker].name}, ${zone === 0 || zone === 3 ? 'in una End Zone' : zone === 1 ? 'nella tua metà' : 'nella metà avversaria'}`,
        `Field: ${teams[view.attacker].name} with the disc, ${zone === 0 || zone === 3 ? 'in an end zone' : zone === 1 ? 'in your half' : 'in the opponent’s half'}`,
      )}
      className="absolute inset-0"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible drop-shadow-[0_6px_10px_rgb(0_0_0/0.3)]" aria-hidden>
        <defs>
          <clipPath id="pitch"><path d={OUTLINE} /></clipPath>
        </defs>
        <g clipPath="url(#pitch)">
          <rect width="100" height="100" fill="#14a262" />
          {[21, 31, 41.5, 52, 63, 74].map((top, i) => (
            <rect key={top} y={top} width="100" height={5 + i * 0.3} fill="#109058" />
          ))}
          <rect width="100" height="16" fill="#1d4b80" />
          <rect y="80" width="100" height="20" fill="#9f2f42" />
          <ellipse cx="50" cy="48" rx="28.5" ry="24" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          {targetRel !== null && (
            <rect y={ZONES[targetRel].top} width="100" height={ZONES[targetRel].bottom - ZONES[targetRel].top} fill="#fcc419" fillOpacity=".38" />
          )}
          <path d="M0 16 H100 M0 80 H100" stroke="#fff" strokeWidth="4" vectorEffect="non-scaling-stroke" />
          <path d="M0 47 H100" stroke="#fff" strokeOpacity=".75" strokeWidth="3" strokeDasharray="9 6" vectorEffect="non-scaling-stroke" />
          <path d={`M${laneX(6)} 6 L${laneX(95)} 95`} stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeDasharray="0.1 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {trapped && <path d="M5 0 L0 100" stroke="#ff2d55" strokeWidth="26" strokeOpacity=".75" vectorEffect="non-scaling-stroke" />}
        </g>
        <path d={OUTLINE} fill="none" stroke="#fff" strokeWidth="4" vectorEffect="non-scaling-stroke" />
        {/* Where the attack scores */}
        <path
          d={goal === 3 ? 'M6.6 14.8 L7 1.6 H93 L93.4 14.8 Z' : 'M1.8 81.4 H98.2 L98.6 98.8 H1.4 Z'}
          fill="none"
          stroke="#fcc419"
          strokeWidth="4"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {aim !== null && aim !== y && (
          <motion.path
            key={`${y}-${aim}`}
            d={`M${x} ${y} L${laneX(aim)} ${aim} M${laneX(aim) - 5} ${aim + (up ? 4 : -4)} L${laneX(aim)} ${aim} L${laneX(aim) + 5} ${aim + (up ? 4 : -4)}`}
            fill="none"
            stroke="#fcc419"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            initial={{ opacity: 0.4 }}
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.3, repeat: Infinity }}
          />
        )}
      </svg>

      <span className={`${label} bg-[#fcc419] text-[#13213d]`} style={goal === 3 ? { left: '8.5%', top: '2.5%' } : { left: '3%', bottom: '2.5%' }}>
        {tr('Meta', 'Goal')}
      </span>
      <span className={`${label} bg-[#0b5638] text-white`} style={{ left: '7%', top: '18%' }}>
        {mineToScore ? tr('Metà difesa', 'Defense half') : tr('Metà attacco', 'Offense half')}
      </span>
      <span className={`${label} bg-[#0b5638] text-white`} style={{ left: '4%', bottom: '22%' }}>
        {mineToScore ? tr('Metà attacco', 'Offense half') : tr('Metà difesa', 'Defense half')}
      </span>

      {flying ? (
        <PullFlight from={ZONES[goal].disc} to={y} x={x} team={discTeam} />
      ) : (
        <motion.div
          initial={false}
          animate={{ left: `${x}%`, top: `${y}%` }}
          transition={{ type: 'spring', stiffness: 150, damping: 20 }}
          className="pointer-events-none absolute z-[6]"
        >
          <div className="absolute -translate-x-1/2 -translate-y-1/2">
            <Disc team={discTeam} />
          </div>
          {(trapped || view.freeThrowActive || view.isFreeThrowClash) && !pulling && (
            <span
              className={`absolute top-[calc(30*var(--u))] rounded-md px-1.5 py-0.5 text-[max(10px,calc(12*var(--u)))] whitespace-nowrap ${
                trapped ? '-left-[calc(20*var(--u))] bg-rose-600 text-white' : '-translate-x-1/2 bg-[#fcc419]'
              }`}
            >
              {trapped ? tr('Trap: solo Buco', 'Trap: Break only') : 'Free Throw'}
            </span>
          )}
        </motion.div>
      )}
    </div>
  );
};

const Disc: React.FC<{ team: TeamConfig }> = ({ team }) => (
  <span
    className="grid h-[calc(54*var(--u))] w-[calc(54*var(--u))] place-items-center rounded-full bg-white shadow-[0_5px_9px_rgb(0_0_0/0.4)]"
    style={{ border: `calc(4 * var(--u)) solid ${team.colors.primary}` }}
  >
    <span
      className="grid h-[70%] w-[70%] place-items-center rounded-full text-[calc(14*var(--u))] leading-none"
      style={{ backgroundColor: `${team.colors.primary}26`, color: team.colors.primary, boxShadow: `0 0 0 calc(3 * var(--u)) #fff, 0 0 0 calc(4 * var(--u)) ${team.colors.primary}44` }}
    >
      {team.shortName.slice(0, 4)}
    </span>
  </span>
);

const FLIGHT = { duration: (PULL_FLIGHT_MS - 250) / 1000 };

/** The pull, end to end: it still crosses the field with "reduce motion", only straight and calm. */
const PullFlight: React.FC<{ from: number; to: number; x: number; team: TeamConfig }> = ({ from, to, x, team }) => {
  const calm = prefersReducedMotion();
  const start = laneX(from);
  return (
    <MotionConfig reducedMotion="never">
      <motion.span
        className="pointer-events-none absolute z-[7] -mt-2 -ml-4 h-4 w-8 rounded-full bg-black/50 blur-[3px]"
        initial={{ left: `${start}%`, top: `${from}%` }}
        animate={{ left: `${x}%`, top: `${to}%` }}
        transition={{ ...FLIGHT, ease: 'linear' }}
      />
      <motion.div
        data-pull-flight
        className="pointer-events-none absolute z-[25]"
        style={{ x: '-50%', y: '-50%' }}
        initial={{ left: `${start}%`, top: `${from}%` }}
        animate={{ left: [`${start}%`, calm ? `${start}%` : '50%', `${x}%`], top: `${to}%` }}
        transition={{ ...FLIGHT, ease: 'easeInOut' }}
      >
        <motion.div
          animate={calm ? undefined : { scale: [1, 2, 1], rotate: 720 }}
          transition={{ scale: { ...FLIGHT, ease: ['easeOut', 'easeIn'] }, rotate: { ...FLIGHT, ease: 'linear' } }}
        >
          <Disc team={team} />
        </motion.div>
      </motion.div>
    </MotionConfig>
  );
};
