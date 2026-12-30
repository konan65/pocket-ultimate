import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Camera,
  Check,
  Copy,
  Globe,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ConnectionStatus, GameMode } from '../network/types';
import {
  DEFAULT_TEAM_P1,
  DEFAULT_TEAM_P2,
  countTeamCustomCards,
  useTeams,
  type TeamConfig,
  type TeamDivision,
} from '../teams';

interface LobbyProps {
  connStatus: ConnectionStatus;
  connError: string | null;
  roomCode: string | null;
  onStartCpu: (scoreLimit: number, teamIds: [string, string]) => void;
  onStartLocal: (scoreLimit: number, teamIds: [string, string]) => void;
  onCreateOnline: (scoreLimit: number, hostTeamId: string) => void;
  onJoinOnline: (roomCode: string, guestTeamId: string) => void;
  onCancelOnline: () => void;
  onOpenRules: () => void;
}

const SCORE_OPTIONS = [5, 7, 11, 15];
const DIVISION_FILTERS: Array<'Tutte' | TeamDivision> = [
  'Tutte',
  'Open',
  'Women',
  'Mixed',
];

const DIVISION_BADGE_STYLE: Record<TeamDivision, string> = {
  Open: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  Women: 'bg-pink-500/20 text-pink-200 border-pink-400/40',
  Mixed: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
};

export const Lobby: React.FC<LobbyProps> = ({
  connStatus,
  connError,
  roomCode,
  onStartCpu,
  onStartLocal,
  onCreateOnline,
  onJoinOnline,
  onCancelOnline,
  onOpenRules,
}) => {
  const { teams } = useTeams();
  const [mode, setMode] = useState<GameMode>('cpu');
  const [scoreLimit, setScoreLimit] = useState<number>(7);
  const [team1Id, setTeam1Id] = useState<string>(DEFAULT_TEAM_P1.id);
  const [team2Id, setTeam2Id] = useState<string>(DEFAULT_TEAM_P2.id);
  const [divisionFilter, setDivisionFilter] = useState<'Tutte' | TeamDivision>('Tutte');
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

  const renderTeamPicker = (
    label: string,
    selectedId: string,
    onChange: (id: string) => void,
  ) => {
    const visibleTeams = teams.filter(
      (team) =>
        divisionFilter === 'Tutte' ||
        team.isMixTeam ||
        team.divisions.includes(divisionFilter),
    );

    return (
      <div className="space-y-2">
        <label className="text-xs font-bold tracking-wider text-slate-400 uppercase">
          {label}
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {visibleTeams.map((team: TeamConfig) => {
            const active = team.id === selectedId;
            const customCount = countTeamCustomCards(team, teams);
            return (
              <button
                key={team.id}
                type="button"
                onClick={() => onChange(team.id)}
                className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-amber-400 bg-slate-800 ring-1 ring-amber-400/50'
                    : team.isMixTeam
                      ? 'border-cyan-500/35 bg-cyan-950/25 hover:border-cyan-400/60'
                      : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {team.logo ? (
                    <img
                      src={team.logo}
                      alt={team.name}
                      className="h-10 w-10 shrink-0 rounded-lg bg-white/95 object-contain p-1 shadow"
                    />
                  ) : (
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[11px] font-black text-white shadow"
                      style={{
                        background: `linear-gradient(135deg, ${team.colors.primary}, ${team.colors.secondary})`,
                      }}
                    >
                      {team.shortName}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-extrabold text-white">
                        {team.name}
                      </span>
                      {team.isMixTeam && (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {team.isMixTeam ? (
                        <span className="rounded border border-cyan-400/40 bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                          Mix foto LSDF
                        </span>
                      ) : (
                        team.divisions.map((div) => (
                          <span
                            key={div}
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${DIVISION_BADGE_STYLE[div]}`}
                          >
                            {div}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-bold text-slate-300"
                  title="Foto squadra personalizzate configurate"
                >
                  <Camera className="h-2.5 w-2.5 text-amber-300" />
                  {customCount > 0 ? `${customCount}/23` : 'Base'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const isWaitingHost =
    mode === 'online' &&
    roomCode !== null &&
    (connStatus === 'connecting' || connStatus === 'waiting_guest');

  return (
    <div className="px-4 py-6 sm:py-10">
      <div className="mx-auto flex max-w-3xl flex-col justify-center">
        <div className="rounded-3xl border border-emerald-500/25 bg-slate-900/90 p-5 shadow-2xl backdrop-blur sm:p-8">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 items-center justify-center rounded-2xl bg-white px-2.5 shadow-lg">
                <img
                  src="./teams/lsdf-mix/logo.png"
                  alt="LSDF"
                  className="h-8 w-auto object-contain"
                />
              </div>
              <div>
                <div className="text-[11px] font-extrabold tracking-widest text-amber-300 uppercase">
                  ASD Libera Società del Frisbee · Rimini
                </div>
                <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                  Pocket Ultimate
                </h1>
                <p className="text-xs text-slate-400 sm:text-sm">
                  Un gioco originale Palladino Production (Cotarica Rimini)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
            >
              <BookOpen className="h-4 w-4" />
              Regolamento
            </button>
          </div>

          {/* Mode selector */}
          <div className="mt-5 grid grid-cols-3 gap-2">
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
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-extrabold transition sm:flex-row sm:text-sm ${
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

          {/* Division quick filter */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5">
            <span className="text-xs font-bold text-slate-300">
              Filtra squadre LSDF per divisione:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DIVISION_FILTERS.map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => setDivisionFilter(div)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    divisionFilter === div
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {div}
                </button>
              ))}
            </div>
          </div>

          {/* Settings */}
          <div className="mt-4 space-y-5">
            {renderTeamPicker(
              mode === 'online' ? 'La tua Squadra LSDF' : 'Squadra 1 (Tu)',
              team1Id,
              setTeam1Id,
            )}

            {mode !== 'online' &&
              renderTeamPicker(
                mode === 'cpu' ? 'Squadra 2 (CPU)' : 'Squadra 2',
                team2Id,
                setTeam2Id,
              )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                Limite Punteggio (Game to)
              </label>
              <div className="flex flex-wrap gap-2">
                {SCORE_OPTIONS.map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    onClick={() => setScoreLimit(pts)}
                    className={`rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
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
          <div className="mt-6 border-t border-slate-800 pt-5">
            {mode === 'cpu' && (
              <button
                type="button"
                onClick={() => onStartCpu(scoreLimit, [team1Id, team2Id])}
                className="w-full rounded-2xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                Inizia Partita contro CPU
              </button>
            )}

            {mode === 'local' && (
              <button
                type="button"
                onClick={() => onStartLocal(scoreLimit, [team1Id, team2Id])}
                className="w-full rounded-2xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                Inizia Partita Locale (2 Giocatori)
              </button>
            )}

            {mode === 'online' && !isWaitingHost && (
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
                    className="mt-3 w-full rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 transition hover:bg-amber-300"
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
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold tracking-wider text-white uppercase placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => onJoinOnline(joinCode, team1Id)}
                      disabled={!joinCode.trim()}
                      className="shrink-0 rounded-xl bg-sky-500 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
                    >
                      Entra
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isWaitingHost && (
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
                  <button
                    type="button"
                    onClick={copyInvite}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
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
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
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
