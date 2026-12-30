import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Globe,
  Loader2,
  Share2,
  Users,
} from 'lucide-react';
import type { ConnectionStatus, GameMode } from '../network/types';
import { TeamSelect } from './TeamSelect';
import { TutorialInvite } from '../tutorial/TutorialInvite';
import {
  DEFAULT_TEAM_P1,
  DEFAULT_TEAM_P2,
  useTeams,
} from '../teams';

interface LobbyProps {
  connStatus: ConnectionStatus;
  connError: string | null;
  roomCode: string | null;
  /** True while entering someone else's room, false while hosting */
  isJoining: boolean;
  onStartCpu: (scoreLimit: number, teamIds: [string, string]) => void;
  onStartLocal: (scoreLimit: number, teamIds: [string, string]) => void;
  onCreateOnline: (scoreLimit: number, hostTeamId: string) => void;
  onJoinOnline: (roomCode: string, guestTeamId: string) => void;
  onCancelOnline: () => void;
  onOpenRules: () => void;
  tutorialSeen: boolean;
  /** Null while a room is open: the tutorial would hide the opponent arriving */
  onOpenTutorial: (() => void) | null;
}

const SCORE_OPTIONS = [5, 7, 11, 15];
export const Lobby: React.FC<LobbyProps> = ({
  connStatus,
  connError,
  roomCode,
  isJoining,
  onStartCpu,
  onStartLocal,
  onCreateOnline,
  onJoinOnline,
  onCancelOnline,
  onOpenRules,
  tutorialSeen,
  onOpenTutorial,
}) => {
  const { teams } = useTeams();
  const [mode, setMode] = useState<GameMode>('cpu');
  const [scoreLimit, setScoreLimit] = useState<number>(7);
  const [team1Id, setTeam1Id] = useState<string>(DEFAULT_TEAM_P1.id);
  const [team2Id, setTeam2Id] = useState<string>(DEFAULT_TEAM_P2.id);
  const [joinCode, setJoinCode] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Fallback sicuro se una squadra selezionata è stata rimossa dal manifest
  useEffect(() => {
    if (teams.length === 0) return;
    if (!teams.some((t) => t.id === team1Id)) {
      setTeam1Id(teams[0].id);
    }
    if (!teams.some((t) => t.id === team2Id)) {
      setTeam2Id((teams[1] ?? teams[0]).id);
    }
  }, [teams, team1Id, team2Id]);

  // Support direct ?room=PU-XXXX invite links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setMode('online');
      setJoinCode(roomParam.toUpperCase());
    }
  }, []);

  const inviteUrl = roomCode
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`
    : '';

  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  // On phones the system sheet sends the invite straight to WhatsApp & co.
  const canShare = typeof navigator.share === 'function';
  const shareInvite = async () => {
    try {
      await navigator.share({
        title: 'Pocket Ultimate',
        text: `Ti sfido a Pocket Ultimate! Stanza ${roomCode}`,
        url: inviteUrl,
      });
    } catch {
      // Share sheet closed by the user
    }
  };

  const isWaiting =
    mode === 'online' &&
    roomCode !== null &&
    (connStatus === 'connecting' || connStatus === 'waiting_guest');

  return (
    <div className="px-3 py-4 sm:px-4 sm:py-10">
      <div className="mx-auto flex max-w-3xl flex-col justify-center">
        <div className="rounded-3xl border border-emerald-500/25 bg-slate-900/90 p-4 shadow-2xl backdrop-blur sm:p-8">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4 sm:gap-4 sm:pb-5">
            <div className="flex items-center gap-3 sm:gap-3.5">
              <div className="flex h-11 shrink-0 items-center justify-center rounded-2xl bg-white px-2 shadow-lg sm:h-12 sm:px-2.5">
                <img
                  src="./teams/lsdf-mix/logo.png"
                  alt="LSDF"
                  className="h-7 w-auto object-contain sm:h-8"
                />
              </div>
              <div>
                <div className="text-[10px] font-extrabold tracking-widest text-amber-300 uppercase sm:text-[11px]">
                  ASD Libera Società del Frisbee · Rimini
                </div>
                <h1 className="text-xl font-black tracking-tight text-white sm:text-3xl">
                  Pocket Ultimate
                </h1>
                <p className="text-xs text-slate-400 sm:text-sm">
                  Un gioco originale Palladino Production (Cotarica Rimini)
                </p>
              </div>
            </div>

            <div className="flex w-full items-stretch gap-2 sm:w-auto">
            {onOpenTutorial && <TutorialInvite seen={tutorialSeen} onStart={onOpenTutorial} />}
            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex min-h-11 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs sm:flex-row sm:gap-1.5 sm:px-3.5 font-bold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
            >
              <BookOpen className="h-4 w-4" />
              Regolamento
            </button>
            </div>
          </div>

          {/* Mode selector */}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5">
            {[
              { id: 'online' as const, label: 'Online P2P', icon: Globe },
              { id: 'cpu' as const, label: 'Contro CPU', icon: Bot },
              { id: 'local' as const, label: 'Locale 2P', icon: Users },
            ].map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-extrabold transition sm:flex-row sm:gap-1.5 sm:px-3 sm:py-3 sm:text-sm ${
                    active
                      ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Settings */}
          <div className="mt-4 space-y-4 sm:space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <TeamSelect
                label={mode === 'online' ? 'La tua squadra LSDF' : 'Squadra 1 (tu)'}
                selectedId={team1Id}
                onChange={setTeam1Id}
              />
              {mode !== 'online' && (
                <TeamSelect
                  label={mode === 'cpu' ? 'Squadra 2 (CPU)' : 'Squadra 2'}
                  selectedId={team2Id}
                  onChange={setTeam2Id}
                />
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-300">
                Si vince a
              </span>
              <div className="grid grid-cols-4 gap-2">
                {SCORE_OPTIONS.map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    onClick={() => setScoreLimit(pts)}
                    className={`h-11 rounded-xl border px-1 text-xs font-extrabold transition ${
                      scoreLimit === pts
                        ? 'border-amber-400 bg-amber-400 text-slate-950'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {pts} punti
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Error banner */}
          {connError && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
              {connError}
            </div>
          )}

          {/* Mode Actions */}
          <div className="mt-5 border-t border-slate-800 pt-4 sm:mt-6 sm:pt-5">
            {mode === 'cpu' && (
              <button
                type="button"
                onClick={() => onStartCpu(scoreLimit, [team1Id, team2Id])}
                className="min-h-11 w-full rounded-2xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                Inizia Partita contro CPU
              </button>
            )}

            {mode === 'local' && (
              <button
                type="button"
                onClick={() => onStartLocal(scoreLimit, [team1Id, team2Id])}
                className="min-h-11 w-full rounded-2xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                Inizia Partita Locale (2 Giocatori)
              </button>
            )}

            {mode === 'online' && !isWaiting && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <h3 className="text-sm font-extrabold text-white">
                    Crea una nuova stanza
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Genera un codice stanza o un link diretto da inviare al tuo avversario.
                  </p>
                  <button
                    type="button"
                    onClick={() => onCreateOnline(scoreLimit, team1Id)}
                    className="mt-3 h-11 w-full rounded-xl bg-amber-400 px-4 text-xs font-black text-slate-950 transition hover:bg-amber-300"
                  >
                    Crea Stanza Online
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <h3 className="text-sm font-extrabold text-white">
                    Unisciti a una stanza
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Inserisci il codice stanza ricevuto (es. PU-4K9M).
                  </p>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="PU-XXXX"
                      aria-label="Codice stanza"
                      autoCapitalize="characters"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      className="h-11 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 text-base font-bold tracking-wider text-white uppercase placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => onJoinOnline(joinCode, team1Id)}
                      disabled={!joinCode.trim()}
                      className="h-11 shrink-0 rounded-xl bg-sky-500 px-4 text-xs font-black text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
                    >
                      Entra
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isWaiting && isJoining && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
                <span className="inline-flex items-center gap-2 text-sm font-extrabold text-amber-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Entro nella stanza {roomCode}
                </span>
                <button
                  type="button"
                  onClick={onCancelOnline}
                  className="h-11 rounded-lg border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-slate-200 hover:bg-slate-700"
                >
                  Annulla
                </button>
              </div>
            )}

            {isWaiting && !isJoining && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-center">
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-amber-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  In attesa dell’avversario nella stanza {roomCode}
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  Condividi il codice <strong>{roomCode}</strong> oppure il link diretto:
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <code className="max-w-full truncate rounded-lg bg-slate-950 px-3 py-1.5 text-xs text-slate-200">
                    {inviteUrl}
                  </code>
                  {canShare && (
                    <button
                      type="button"
                      onClick={shareInvite}
                      className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Share2 className="h-4 w-4" />
                      Invita
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={copyInvite}
                    className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-amber-400/60 px-4 text-sm font-extrabold text-amber-200 hover:bg-amber-400/15"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copiato!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copia Link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelOnline}
                    className="h-11 rounded-lg border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-slate-200 hover:bg-slate-700"
                  >
                    Annulla
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
