import React from 'react';
import { tr } from '../i18n';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Flame, ShieldAlert, Target } from 'lucide-react';
import type { FieldZone, PlayerIndex } from '../engine/types';
import type { TeamConfig } from '../teams';

interface FieldBoardProps {
  discZone: FieldZone;
  prevDiscZone: FieldZone;
  attacker: PlayerIndex;
  trapped: boolean;
  freeThrowActive: boolean;
  teams: readonly [TeamConfig, TeamConfig];
  /** Pitch only, filling the height left by the rest of the mobile screen */
  fluid?: boolean;
  /** Zone the selected or played throw would reach */
  targetZone?: FieldZone | null;
}

export const ZONE_X_PERCENT: Record<FieldZone, number> = {
  0: 9,
  1: 34,
  2: 66,
  3: 91,
};

export const ZONE_SPAN: Record<FieldZone, React.CSSProperties> = {
  0: { left: 0, width: '18%' },
  1: { left: '18%', width: '32%' },
  2: { left: '50%', width: '32%' },
  3: { left: '82%', width: '18%' },
};

export const FieldBoard: React.FC<FieldBoardProps> = ({
  discZone,
  attacker,
  trapped,
  freeThrowActive,
  teams,
  fluid = false,
  targetZone = null,
}) => {
  const attackingTeam = teams[attacker];
  const defendingTeam = teams[attacker === 0 ? 1 : 0];
  const targetEzZone: FieldZone = attacker === 0 ? 3 : 0;
  const zoneName =
    discZone === 0 || discZone === 3
      ? tr(
          `End Zone ${teams[discZone === 0 ? 0 : 1].name}`,
          `${teams[discZone === 0 ? 0 : 1].name} end zone`,
        )
      : tr(
          `metà campo ${teams[discZone === 1 ? 0 : 1].name}`,
          `${teams[discZone === 1 ? 0 : 1].name} half`,
        );
  const discX = ZONE_X_PERCENT[discZone];
  const discY = trapped ? (fluid ? 78 : 86) : 50;

  const pitch = (
    <div
      role="img"
      aria-label={tr(
        `Campo: disco in ${zoneName}, attacca ${attackingTeam.name}`,
        `Field: disc in ${zoneName}, ${attackingTeam.name} on offense`,
      )}
      className={`relative overflow-hidden rounded-lg border-[3px] border-white/90 bg-emerald-800 shadow-inner ultimate-turf ${
        fluid ? 'min-h-16 flex-1' : ''
      }`}
    >
      {/* Field grid with realistic Ultimate proportions: 18% EZ | 32% Half | 32% Half | 18% EZ */}
      <div
        className={`relative grid grid-cols-[18%_32%_32%_18%] ${
          fluid ? 'h-full' : 'h-56 sm:h-68 md:h-76'
        }`}
      >
        {/* Left End Zone (Team 0 home EZ, Team 1 scoring target) */}
        <div
          className={`relative flex flex-col items-center justify-center border-r-[3px] border-white/90 transition-all ${
            targetEzZone === 0 ? 'ring-2 ring-inset ring-amber-300/80' : ''
          }`}
          style={{
            backgroundColor:
              targetEzZone === 0
                ? `${teams[0].colors.primary}66`
                : `${teams[0].colors.primary}38`,
          }}
        >
          {!fluid && <ConeMarker className="left-1.5 top-1.5" />}
          {!fluid && <ConeMarker className="right-1.5 top-1.5" />}
          {!fluid && <ConeMarker className="bottom-1.5 left-1.5" />}
          {!fluid && <ConeMarker className="bottom-1.5 right-1.5" />}

          <span className="-rotate-90 whitespace-nowrap select-none text-xs font-black tracking-[0.26em] text-white/65 uppercase sm:text-base">
            {fluid ? teams[0].shortName : `${teams[0].shortName} EZ`}
          </span>

          {targetEzZone === 0 && (
            <span className="absolute top-1 inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 sm:top-2.5 sm:gap-1 sm:px-2.5 text-[10px] font-black text-slate-950 shadow">
              <Target className="h-3 w-3" />
              {tr('META', 'GOAL')}
            </span>
          )}
        </div>

        {/* Left Half (Zone 1) */}
        <div
          className={`relative flex flex-col items-center justify-between border-r-2 border-dashed border-white/60 p-1 sm:p-3 ${
            discZone === 1 ? 'bg-white/5' : ''
          }`}
        >
          <span className={`rounded-md bg-slate-950/60 py-0.5 text-[10px] font-bold whitespace-nowrap text-emerald-100 uppercase ${fluid ? 'px-1' : 'px-2 tracking-wider'}`}>
            {attacker === 0 ? tr('Metà Attacco', 'Offense half') : tr('Metà Difesa', 'Defense half')}
          </span>
          <div className={`pointer-events-none flex-col items-center select-none ${fluid ? 'hidden' : 'flex'}`}>
            <span className="text-2xl font-black text-white/40">✕</span>
            <span className="text-[9px] font-bold tracking-widest text-white/40 uppercase">
              Brick
            </span>
          </div>
          <div className="h-3" />
        </div>

        {/* Right Half (Zone 2) */}
        <div
          className={`relative flex flex-col items-center justify-between border-r-[3px] border-white/90 p-1 sm:p-3 ${
            discZone === 2 ? 'bg-white/5' : ''
          }`}
        >
          <span className={`rounded-md bg-slate-950/60 py-0.5 text-[10px] font-bold whitespace-nowrap text-emerald-100 uppercase ${fluid ? 'px-1' : 'px-2 tracking-wider'}`}>
            {attacker === 1 ? tr('Metà Attacco', 'Offense half') : tr('Metà Difesa', 'Defense half')}
          </span>
          <div className={`pointer-events-none flex-col items-center select-none ${fluid ? 'hidden' : 'flex'}`}>
            <span className="text-2xl font-black text-white/40">✕</span>
            <span className="text-[9px] font-bold tracking-widest text-white/40 uppercase">
              Brick
            </span>
          </div>
          <div className="h-3" />
        </div>

        {/* Right End Zone (Team 1 home EZ, Team 0 scoring target) */}
        <div
          className={`relative flex flex-col items-center justify-center transition-all ${
            targetEzZone === 3 ? 'ring-2 ring-inset ring-amber-300/80' : ''
          }`}
          style={{
            backgroundColor:
              targetEzZone === 3
                ? `${teams[1].colors.primary}66`
                : `${teams[1].colors.primary}38`,
          }}
        >
          {!fluid && <ConeMarker className="left-1.5 top-1.5" />}
          {!fluid && <ConeMarker className="right-1.5 top-1.5" />}
          {!fluid && <ConeMarker className="bottom-1.5 left-1.5" />}
          {!fluid && <ConeMarker className="bottom-1.5 right-1.5" />}

          <span className="rotate-90 whitespace-nowrap select-none text-xs font-black tracking-[0.26em] text-white/65 uppercase sm:text-base">
            {fluid ? teams[1].shortName : `${teams[1].shortName} EZ`}
          </span>

          {targetEzZone === 3 && (
            <span className="absolute top-1 inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 sm:top-2.5 sm:gap-1 sm:px-2.5 text-[10px] font-black text-slate-950 shadow">
              <Target className="h-3 w-3" />
              {tr('META', 'GOAL')}
            </span>
          )}
        </div>
      </div>

      {/* Where the selected throw would land */}
      {targetZone !== null && (
        <div
          className="pointer-events-none absolute inset-y-0 border-4 border-dashed border-amber-300 bg-amber-300/15"
          style={ZONE_SPAN[targetZone]}
        />
      )}

      {/* Attack direction chevrons across the turf */}
      <div className="pointer-events-none absolute inset-x-[20%] top-1/2 flex -translate-y-1/2 items-center justify-around opacity-40">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="animate-shimmer-arrows text-amber-200"
            style={{ animationDelay: `${i * 0.18}s` }}
          >
            {attacker === 0 ? (
              <ArrowRight className="h-7 w-7 sm:h-8 sm:w-8" />
            ) : (
              <ArrowLeft className="h-7 w-7 sm:h-8 sm:w-8" />
            )}
          </div>
        ))}
      </div>

      {/* Sideline Trap hazard strip along bottom line when trapped */}
      {trapped && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-rose-600/70 via-rose-500/30 to-transparent" />
      )}

      {/* Animated 175g Frisbee Disc Token */}
      <motion.div
        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
        animate={{
          left: `${discX}%`,
          top: `${discY}%`,
        }}
        transition={{
          type: 'spring',
          stiffness: 170,
          damping: 20,
          mass: 0.85,
        }}
      >
        <div className="mx-auto flex flex-col items-center">
          <motion.div
            key={`${discZone}-${attacker}-${trapped}`}
            initial={{ scale: 0.78, rotateY: 0 }}
            animate={{ scale: 1, rotateY: 360 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="relative flex h-14 w-14 items-center justify-center rounded-full shadow-2xl sm:h-16 sm:w-16 low:h-11 low:w-11 short:h-11 short:w-11"
            style={{
              backgroundColor: attackingTeam.colors.discBg,
              border: `3px solid ${attackingTeam.colors.primary}`,
              boxShadow:
                '0 12px 24px rgba(0,0,0,0.6), inset 0 2px 6px rgba(255,255,255,0.65)',
            }}
          >
            <svg viewBox="0 0 64 64" className="h-full w-full">
              <circle
                cx="32"
                cy="32"
                r="25"
                fill="none"
                stroke={attackingTeam.colors.discText}
                strokeWidth="1.5"
                strokeOpacity="0.45"
              />
              <circle
                cx="32"
                cy="32"
                r="20"
                fill="none"
                stroke={attackingTeam.colors.discText}
                strokeWidth="1.2"
                strokeOpacity="0.3"
                strokeDasharray="3 2"
              />
              <circle
                cx="32"
                cy="32"
                r="15"
                fill={attackingTeam.colors.primary}
                fillOpacity="0.16"
              />
              <text
                x="32"
                y="35"
                textAnchor="middle"
                fill={attackingTeam.colors.discText}
                fontSize="10"
                fontWeight="900"
                fontFamily="sans-serif"
              >
                {attackingTeam.shortName}
              </text>
            </svg>
          </motion.div>

          <span
            className={`mt-1 rounded px-2 ${fluid ? 'hidden' : ''} py-0.5 text-[9px] font-black tracking-wide uppercase shadow ${
              trapped
                ? 'bg-rose-600 text-white'
                : 'bg-slate-950/90 text-amber-300'
            }`}
          >
            {trapped ? 'Sideline Trap' : tr('Centro', 'Middle')}
          </span>
        </div>
      </motion.div>
    </div>
  );

  if (fluid) return pitch;

  return (
    <section className="rounded-2xl border border-emerald-500/35 bg-slate-900/95 p-3 shadow-2xl sm:p-4">
      {/* Top status strip above pitch */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-1 font-extrabold text-rose-200 ring-1 ring-rose-500/40">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: attackingTeam.colors.primary }}
            />
            {tr('ATTACCO', 'OFFENSE')}: {attackingTeam.name}
            {attacker === 0 ? (
              <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <ArrowLeft className="h-3.5 w-3.5 text-amber-300" />
            )}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-1 font-bold text-sky-200 ring-1 ring-sky-500/30">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: defendingTeam.colors.primary }}
            />
            {tr('DIFESA', 'DEFENSE')}: {defendingTeam.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {trapped && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/70 bg-rose-500/25 px-2.5 py-1 text-[11px] font-black text-rose-200 animate-pulse">
              <ShieldAlert className="h-3.5 w-3.5" />
              {tr('SIDELINE TRAP (Solo Break!)', 'SIDELINE TRAP (Break only!)')}
            </span>
          )}
          {freeThrowActive && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-amber-400/20 px-2.5 py-1 text-[11px] font-black text-amber-200">
              <Flame className="h-3.5 w-3.5" />
              {tr('FREE THROW ATTIVO', 'FREE THROW ACTIVE')}
            </span>
          )}
        </div>
      </div>

      {/* Outer Grass Perimeter (Sideline/Endline apron) */}
      <div className="rounded-2xl bg-emerald-950/90 p-2.5 shadow-inner ring-1 ring-emerald-700/40 sm:p-3.5">
        {/* Realistic Wide Ultimate Field */}
        {pitch}
      </div>
    </section>
  );
};

const ConeMarker: React.FC<{ className: string }> = ({ className }) => (
  <span
    className={`pointer-events-none absolute h-3 w-3 rounded-sm bg-orange-400 shadow ring-1 ring-white/90 ${className}`}
  />
);
