import React from 'react';
import { BookOpen, History, LogOut, Wifi, WifiOff } from 'lucide-react';
import type { PlayerIndex, PublicPlayerView } from '../engine/types';
import type { ConnectionStatus, GameMode } from '../network/types';
import type { TeamConfig } from '../teams';

interface ScoreboardProps {
  view: PublicPlayerView;
  teams: [TeamConfig, TeamConfig];
  mode: GameMode;
  connStatus: ConnectionStatus;
  roomCode: string | null;
  onOpenRules: () => void;
  onToggleLog: () => void;
  onLeave: () => void;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({
  view,
  teams,
  mode,
  connStatus,
  roomCode,
  onOpenRules,
  onToggleLog,
  onLeave,
}) => {
  const renderTeamBadge = (idx: PlayerIndex) => {
    const team = teams[idx];
    const isAttacker = view.attacker === idx;
    const isMe = view.myIndex === idx;
    const oppCards =
      idx === view.myIndex
        ? `${view.myHand.offense.length}A · ${view.myHand.defense.length}D`
        : `${view.opponentOffenseCount}A · ${view.opponentDefenseCount}D`;

    return (
      <div
        className={`flex flex-1 items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
          isAttacker
            ? 'border-amber-400/70 bg-slate-900 shadow-md shadow-amber-500/10'
            : 'border-slate-800 bg-slate-900/70'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {team.logo ? (
            <img
              src={team.logo}
              alt={team.name}
              className="h-9 w-9 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white shadow"
              style={{
                background: `linear-gradient(135deg, ${team.colors.primary}, ${team.colors.secondary})`,
              }}
            >
              {team.shortName}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-extrabold text-white">
                {team.name}
              </span>
              {isMe && (
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 uppercase">
                  Tu
                </span>
              )}
              {mode === 'cpu' && idx === 1 && (
                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-bold text-purple-300 uppercase">
                  CPU
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <span className={isAttacker ? 'font-bold text-rose-300' : 'font-bold text-sky-300'}>
                {isAttacker ? 'ATTACCO' : 'DIFESA'}
              </span>
              <span>·</span>
              <span>Mano: {oppCards}</span>
            </div>
          </div>
        </div>

        <div className="text-2xl font-black tabular-nums text-white sm:text-3xl">
          {view.scores[idx]}
        </div>
      </div>
    );
  };

  return (
    <header className="space-y-2.5">
      {/* Top utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-extrabold tracking-wide text-amber-300 uppercase border border-slate-800">
            Pocket Ultimate
          </span>
          <span className="rounded-lg bg-slate-900 px-2.5 py-1 border border-slate-800">
            Punto <strong>{view.pointNumber}</strong> · Si gioca a{' '}
            <strong>{view.scoreLimit}</strong>
          </span>
          <span className="hidden rounded-lg bg-slate-900 px-2.5 py-1 border border-slate-800 sm:inline-block">
            Mazzi: <strong className="text-rose-300">{view.offenseDeckCount}A</strong> /{' '}
            <strong className="text-sky-300">{view.defenseDeckCount}D</strong>
          </span>
          {mode === 'online' && roomCode && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold ${
                connStatus === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {connStatus === 'connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {roomCode}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Regolamento</span>
          </button>
          <button
            type="button"
            onClick={onToggleLog}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-200 transition hover:border-sky-400/60 hover:text-white"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cronologia</span>
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 font-semibold text-rose-200 transition hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Esci</span>
          </button>
        </div>
      </div>

      {/* Team Score Cards */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {renderTeamBadge(0)}
        {renderTeamBadge(1)}
      </div>
    </header>
  );
};
