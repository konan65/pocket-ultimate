import React from 'react';
import { tr } from '../i18n';
import { Layers, Menu, WifiOff, type LucideIcon } from 'lucide-react';
import type { PlayerIndex, PublicPlayerView } from '../engine/types';
import type { SeriesInfo } from '../network/series';
import type { TeamPair } from './gameText';

interface ScoreboardProps {
  view: PublicPlayerView;
  teams: TeamPair;
  offline: boolean;
  onOpenDiscards: () => void;
  onOpenMenu: () => void;
  /** Same entries as the menu: large screens show them directly */
  actions: { label: string; Icon: LucideIcon; onClick: () => void }[];
  /** Tutorial only: replaces the menu with a way out */
  onSkip?: () => void;
  series?: SeriesInfo | null;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({
  view,
  teams,
  offline,
  onOpenDiscards,
  onOpenMenu,
  actions,
  onSkip,
  series = null,
}) => {
  const renderTeam = (idx: PlayerIndex) => {
    const team = teams[idx];
    return (
      <div className={`flex min-w-0 items-center gap-2 ${idx === 1 ? 'flex-row-reverse' : ''}`}>
        <div className={`shrink-0 rounded-lg ${view.attacker === idx ? 'ring-2 ring-amber-400' : ''}`}>
          {team.logo ? (
            <img
              src={team.logo}
              alt=""
              className="h-9 w-9 rounded-lg bg-white/95 object-contain p-0.5"
            />
          ) : (
            <div
              aria-hidden
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[11px] font-black text-white"
              style={{
                background: `linear-gradient(135deg, ${team.colors.primary}, ${team.colors.secondary})`,
              }}
            >
              {team.shortName}
            </div>
          )}
        </div>
        <span className="hidden min-w-0 truncate text-sm font-extrabold text-white sm:block desk:text-lg">
          {team.name}
          {view.myIndex === idx && tr(' (tu)', ' (you)')}
        </span>
        <span
          className="text-2xl font-black text-white tabular-nums desk:text-4xl"
          aria-label={`${team.name}: ${view.scores[idx]}`}
        >
          {view.scores[idx]}
        </span>
      </div>
    );
  };

  const buttonClass =
    'flex h-11 min-w-11 items-center desk:px-3 justify-center gap-1.5 rounded-lg text-sm font-semibold text-slate-200 transition hover:bg-slate-800 short:h-10';

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 short:h-10">
      <div className="flex min-w-0 items-center gap-3 desk:gap-6">
        {renderTeam(0)}
        <div className="shrink-0 text-center text-[11px] leading-tight text-slate-300 desk:text-sm">
          {offline ? (
            <WifiOff className="mx-auto h-4 w-4 text-rose-300" aria-label={tr('Connessione persa', 'Connection lost')} />
          ) : (
            <>
              {series
                ? `${tr('Partita', 'Match')} ${series.game}/3`
                : `${tr('Punto', 'Point')} ${view.pointNumber}`}
              <br />
              {series ? `${tr('serie', 'series')} ${series.wins[view.myIndex]}-${series.wins[view.myIndex === 0 ? 1 : 0]}` : `${tr('a', 'to')} ${view.scoreLimit}`}
            </>
          )}
        </div>
        {renderTeam(1)}
      </div>
      {onSkip ? (
        <button type="button" onClick={onSkip} className={`${buttonClass} px-3`}>
          {tr('Salta', 'Skip')}
        </button>
      ) : (
      <nav className="flex shrink-0">
        <button type="button" onClick={onOpenDiscards} aria-label={tr('Carte già giocate', 'Cards already played')} className={buttonClass}>
          <Layers className="h-5 w-5 text-amber-300" />
          <span className="hidden desk:inline">{tr('Giocate', 'Played')}</span>
          {view.offenseDiscardCount + view.defenseDiscardCount}
        </button>
        {actions.map(({ label, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className="hidden h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 desk:flex"
          >
            <Icon className="h-5 w-5 text-amber-300" />
            <span className="hidden min-[1400px]:inline">{label}</span>
          </button>
        ))}
        <button type="button" onClick={onOpenMenu} aria-label="Menu" className={`${buttonClass} desk:hidden`}>
          <Menu className="h-6 w-6" />
        </button>
      </nav>
      )}
    </header>
  );
};
