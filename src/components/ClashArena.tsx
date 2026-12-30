import React from 'react';
import { Award, ShieldAlert, SkipForward, Swords, Trophy } from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS, getOffenseSkillCoefficient } from '../engine/cards';
import { toRelZone } from '../engine/engine';
import type { PlayerAction, PublicPlayerView } from '../engine/types';
import type { TeamConfig } from '../teams';
import { DiceRoller } from './DiceRoller';
import { GameCard } from './GameCard';

interface ClashArenaProps {
  view: PublicPlayerView;
  teams: [TeamConfig, TeamConfig];
  isCpuWaiting: boolean;
  onAction: (action: PlayerAction) => void;
  onRematch: () => void;
  onBackToLobby: () => void;
}

export const ClashArena: React.FC<ClashArenaProps> = ({
  view,
  teams,
  isCpuWaiting,
  onAction,
  onRematch,
  onBackToLobby,
}) => {
  const me = view.myIndex;
  const isMyOffense = view.attacker === me;
  const isMyDefense = view.defender === me;
  const relZone = toRelZone(view.discZone, view.attacker);

  const outcomeBannerColors: Record<string, string> = {
    complete: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
    score: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
    turnover: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
    cancelled: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
    pull: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-200',
    info: 'border-slate-700 bg-slate-800/70 text-slate-200',
  };

  if (view.phase === 'GAME_OVER' && view.winner !== null) {
    const winningTeam = teams[view.winner];
    const iWon = view.winner === me;
    return (
      <div className="rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/40 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
          <Trophy className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-black text-white">
          {winningTeam.name} vince la partita!
        </h2>
        <p className="mt-1 text-sm text-slate-300">
          Risultato finale: {view.scores[0]} - {view.scores[1]} ·{' '}
          {iWon ? 'Grande vittoria!' : 'Bella partita — Spirit of the Game!'}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-amber-300"
          >
            <Award className="h-4 w-4" />
            Rivincita
          </button>
          <button
            type="button"
            onClick={onBackToLobby}
            className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-slate-700"
          >
            Torna alla Lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow-xl sm:p-4">
      {/* Last event banner */}
      {view.lastResolution && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 ${
            outcomeBannerColors[view.lastResolution.outcome] ?? outcomeBannerColors.info
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-extrabold">
              {view.lastResolution.title}
            </span>
            {view.lastResolution.roll !== undefined &&
              view.lastResolution.roll > 0 && (
                <span className="rounded-md bg-slate-950/60 px-2 py-0.5 text-xs font-bold">
                  Dado: {view.lastResolution.roll}
                  {view.lastResolution.needed !== undefined
                    ? ` (serve ${view.lastResolution.needed}+)`
                    : ''}
                </span>
              )}
          </div>
          <p className="mt-0.5 text-xs opacity-90">{view.lastResolution.detail}</p>
        </div>
      )}

      {/* Phase controls */}
      {view.phase === 'PULL_ROLL' && (
        <div className="flex flex-col items-center gap-3 py-3 text-center">
          <p className="text-sm font-semibold text-slate-200">
            {isMyDefense
              ? 'Tocca a te: tira il dado per eseguire il Pull!'
              : `In attesa che ${teams[view.defender].name} esegua il Pull...`}
          </p>
          {isMyDefense && !isCpuWaiting && (
            <DiceRoller
              label="Lancia il Pull (d6)"
              sublabel="1: metà dif. · 2: metà off. · 3-5: End Zone · 6: Pull perfetto!"
              onRoll={() => onAction({ type: 'ROLL_PULL', player: me })}
            />
          )}
        </div>
      )}

      {view.phase === 'PULL_6_CHOICE' && (
        <div className="space-y-3 py-2 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
            Pull perfetto da 6!
          </div>
          {isMyDefense && !isCpuWaiting ? (
            <>
              <p className="text-sm text-slate-200">
                Scegli come mettere pressione sull’attacco:
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'CHOOSE_PULL_6',
                      player: me,
                      choice: 'TRAP_IN_ENDZONE',
                    })
                  }
                  className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-left transition hover:bg-rose-500/25"
                >
                  <div className="text-sm font-extrabold text-rose-200">
                    Opzione A — Sideline Trap in End Zone
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    L’attacco parte nella propria End Zone già intrappolato (deve giocare una carta Break!).
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'CHOOSE_PULL_6',
                      player: me,
                      choice: 'DROP_PULL_ROLL',
                    })
                  }
                  className="rounded-xl border border-sky-500/50 bg-sky-500/15 p-3 text-left transition hover:bg-sky-500/25"
                >
                  <div className="text-sm font-extrabold text-sky-200">
                    Opzione B — Test di ricezione
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    L’attacco tira d6: con 1 o 2 droppa il Pull e ottieni subito il possesso! Con 3+ parte al centro.
                  </p>
                </button>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-300">
              {teams[view.defender].name} sta scegliendo tra Opzione A e Opzione B...
            </p>
          )}
        </div>
      )}

      {view.phase === 'PULL_6_CATCH_ROLL' && (
        <div className="flex flex-col items-center gap-3 py-3 text-center">
          <p className="text-sm font-semibold text-slate-200">
            {isMyOffense
              ? 'Pull profondo! Tira il dado per non droppare il disco (serve 3+).'
              : `${teams[view.attacker].name} tira per ricevere il Pull...`}
          </p>
          {isMyOffense && !isCpuWaiting && (
            <DiceRoller
              label="Tira Ricezione Pull (3+)"
              sublabel="1-2: Drop (Turnover) · 3-6: Presa sicura in End Zone"
              onRoll={() => onAction({ type: 'ROLL_PULL_CATCH', player: me })}
            />
          )}
        </div>
      )}

      {(view.phase === 'OFFENSE_PLAY' ||
        view.phase === 'DEFENSE_PLAY' ||
        view.phase === 'OFFENSE_ROLL') && (
        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          {/* Clash cards preview */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {view.pendingOffenseCard ? (
              <GameCard
                cardId={view.pendingOffenseCard.typeId}
                team={teams[view.attacker]}
                currentRelZone={relZone}
                compact
              />
            ) : (
              <div className="flex h-40 w-32 flex-col items-center justify-center rounded-xl border-2 border-dashed border-rose-500/40 bg-rose-950/20 p-3 text-center text-xs text-rose-200/80 sm:w-36">
                <Swords className="mb-1.5 h-6 w-6 opacity-70" />
                <span>
                  {isMyOffense
                    ? 'Scegli una carta Attacco dalla tua mano'
                    : `Attesa carta di ${teams[view.attacker].name}...`}
                </span>
              </div>
            )}

            <div className="text-xs font-black text-slate-400">VS</div>

            {view.pendingDefenseCard ? (
              <GameCard
                cardId={view.pendingDefenseCard.typeId}
                team={teams[view.defender]}
                compact
              />
            ) : (
              <div className="flex h-40 w-32 flex-col items-center justify-center rounded-xl border-2 border-dashed border-sky-500/40 bg-sky-950/20 p-3 text-center text-xs text-sky-200/80 sm:w-36">
                <ShieldAlert className="mb-1.5 h-6 w-6 opacity-70" />
                <span>
                  {view.phase === 'DEFENSE_PLAY'
                    ? isMyDefense
                      ? view.isFreeThrowClash
                        ? 'Free Throw! Gioca Layout D, Travel o Passa'
                        : 'Scegli una carta Difesa'
                      : `Attesa risposta di ${teams[view.defender].name}...`
                    : 'Difesa in attesa'}
                </span>
              </div>
            )}
          </div>

          {/* Right side action / calculation */}
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            {view.phase === 'OFFENSE_PLAY' && (
              <div className="space-y-1">
                <div className="text-sm font-bold text-white">
                  {isMyOffense
                    ? view.trapped
                      ? 'Sei in Sideline Trap: gioca una carta Break!'
                      : view.freeThrowActive
                        ? 'Free Throw attivo: gioca il tuo prossimo lancio!'
                        : 'Tocca a te: seleziona un lancio dalla mano Attacco.'
                    : `Turno di attacco per ${teams[view.attacker].name}...`}
                </div>
                {view.freeThrowActive && (
                  <p className="text-xs text-amber-300">
                    I lanci non-Huck godono del Free Throw (solo Layout D o Travel possono fermarti).
                  </p>
                )}
              </div>
            )}

            {view.phase === 'DEFENSE_PLAY' && view.pendingOffenseCard && (
              <div className="space-y-2.5">
                <div className="text-sm font-bold text-white">
                  {isMyDefense
                    ? view.isFreeThrowClash
                      ? 'Free Throw avversario!'
                      : `Rispondi a ${OFFENSE_CARDS[view.pendingOffenseCard.typeId].name}`
                    : `${teams[view.defender].name} sta scegliendo la difesa...`}
                </div>
                {isMyDefense && view.isFreeThrowClash && !isCpuWaiting && (
                  <button
                    type="button"
                    onClick={() =>
                      onAction({ type: 'PASS_FREE_THROW', player: me })
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-400/15 px-4 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-400/25"
                  >
                    <SkipForward className="h-4 w-4" />
                    Passa (concedi il Free Throw senza scartare)
                  </button>
                )}
              </div>
            )}

            {view.phase === 'OFFENSE_ROLL' &&
              view.pendingOffenseCard &&
              view.pendingDefenseCard &&
              view.pendingNeededRoll !== null && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-2 text-xs text-slate-200">
                    <div>
                      SC ({getOffenseSkillCoefficient(view.pendingOffenseCard.typeId, relZone)}) + DC (
                      {(() => {
                        const offId = view.pendingOffenseCard.typeId;
                        const defDef = DEFENSE_CARDS[view.pendingDefenseCard.typeId];
                        if (
                          defDef.id === 'reset' ||
                          defDef.id === 'sideline_trap' ||
                          !defDef.effectiveAgainst.includes(offId)
                        ) {
                          return 0;
                        }
                        return defDef.dc ?? 0;
                      })()}
                      ) ={' '}
                      <strong className="text-amber-300">
                        serve {view.pendingNeededRoll}+
                      </strong>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {view.pendingNeededRoll > 6
                        ? 'Serve 6 impossibile: con 1 è Handblock, con 2+ è Turnover nella zona di arrivo.'
                        : '1 = Handblock (stessa zona) · 2+ sotto soglia = Turnover in ricezione.'}
                    </div>
                  </div>

                  {isMyOffense && !isCpuWaiting ? (
                    <DiceRoller
                      label={`Lancia dado (serve ${view.pendingNeededRoll}+)`}
                      onRoll={() =>
                        onAction({ type: 'ROLL_OFFENSE_THROW', player: me })
                      }
                    />
                  ) : (
                    <p className="text-xs font-semibold text-slate-300">
                      In attesa del tiro di dado di {teams[view.attacker].name}...
                    </p>
                  )}
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  );
};
