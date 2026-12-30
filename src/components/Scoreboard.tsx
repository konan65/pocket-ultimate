import React from 'react';
import {
  BookOpen,
  Disc,
  History,
  Layers,
  LogOut,
  Shield,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { PlayerIndex, PublicPlayerView } from '../engine/types';
import type { ConnectionStatus, GameMode } from '../network/types';
import type { TeamConfig } from '../teams';

interface ScoreboardProps {
  view: PublicPlayerView;
  teams: [TeamConfig, TeamConfig];
  mode: GameMode;
  connStatus: ConnectionStatus;
  roomCode: string | null;
  actingPlayer: PlayerIndex | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenDiscards: () => void;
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
  actingPlayer,
  muted,
  onToggleMute,
  onOpenDiscards,
  onOpenRules,
  onToggleLog,
  onLeave,
}) => {
  const renderTeamCard = (idx: PlayerIndex) => {
    const team = teams[idx];
    const isAttacker = view.attacker === idx;
    const isActing = actingPlayer === idx;
    const isMe = view.myIndex === idx;
    const handSummary =
      idx === view.myIndex
        ? `${view.myHand.offense.length}A · ${view.myHand.defense.length}D`
        : `${view.opponentOffenseCount}A · ${view.opponentDefenseCount}D`;

    return (
      <div
        className={`relative flex flex-1 items-center justify-between gap-3 overflow-hidden rounded-2xl border-2 px-3.5 py-2.5 transition-all ${
          isActing
            ? 'border-amber-400 bg-slate-900 shadow-lg shadow-amber-500/15 animate-pulse-ring'
            : isAttacker
              ? 'border-rose-500/50 bg-slate-900/90'
              : 'border-sky-500/35 bg-slate-900/75'
        }`}
      >
        {/* Team color left accent bar */}
        <div
          className="absolute inset-y-0 left-0 w-1.5"
          style={{ backgroundColor: team.colors.primary }}
        />

        <div className="flex min-w-0 items-center gap-3 pl-1">
          {team.logo ? (
            <img
              src={team.logo}
              alt={team.name}
              className="h-10 w-10 shrink-0 rounded-xl bg-white/95 object-contain p-1 shadow"
            />
          ) : (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-black text-white shadow-md"
              style={{
                background: `linear-gradient(135deg, ${team.colors.primary}, ${team.colors.secondary})`,
              }}
            >
              {team.shortName}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-black text-white sm:text-base">
                {team.name}
              </span>
              {isMe && mode !== 'local' && (
                <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300 uppercase">
                  Tu
                </span>
              )}
              {mode === 'local' && isMe && (
                <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300 uppercase">
                  Al controllo
                </span>
              )}
              {mode === 'cpu' && idx === 1 && (
                <span className="rounded-md bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-300 uppercase">
                  CPU
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
              {isAttacker ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-2 py-0.5 font-black text-rose-200 ring-1 ring-rose-400/50">
                  <Disc className="h-3 w-3" />
                  IN ATTACCO
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 font-black text-sky-200 ring-1 ring-sky-400/40">
                  <Shield className="h-3 w-3" />
                  IN DIFESA
                </span>
              )}
              <span className="text-slate-400">Carte: {handSummary}</span>
              {isActing && (
                <span className="font-extrabold text-amber-300">
                  · Tocca a {isMe ? 'te' : 'loro'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end">
          <div className="text-3xl font-black tabular-nums leading-none text-white sm:text-4xl">
            {view.scores[idx]}
          </div>
          <span className="mt-0.5 text-[9px] font-bold tracking-wider text-slate-400 uppercase">
            su {view.scoreLimit}
          </span>
        </div>
      </div>
    );
  };

  return (
    <header className="space-y-2.5">
      {/* Top Broadcast Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-amber-400/30 bg-slate-900 px-2.5 py-1 font-black tracking-wide text-amber-300 uppercase">
            Pocket Ultimate
          </span>
          <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1">
            Punto <strong>{view.pointNumber}</strong> · Game to{' '}
            <strong>{view.scoreLimit}</strong>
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

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Attiva suoni' : 'Disattiva suoni'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenDiscards}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
          >
            <Layers className="h-3.5 w-3.5 text-amber-300" />
            <span>
              Giocate ({view.offenseDiscardCount + view.defenseDiscardCount})
            </span>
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
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Regole</span>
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

      {/* Broadcast Matchup Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {renderTeamCard(0)}
        {renderTeamCard(1)}
      </div>
    </header>
  );
};
