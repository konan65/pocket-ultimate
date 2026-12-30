import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Layers,
  Shield,
  SkipForward,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS, getOffenseSkillCoefficient } from '../engine/cards';
import { toRelZone } from '../engine/engine';
import type {
  DefenseCardId,
  OffenseCardId,
  PlayerAction,
  PublicPlayerView,
} from '../engine/types';
import { resolveCardArt, useTeams, type TeamConfig } from '../teams';
import { DiceRoller } from './DiceRoller';
import { Die3D } from './Die3D';
import { GameCard } from './GameCard';

interface ClashArenaProps {
  view: PublicPlayerView;
  teams: [TeamConfig, TeamConfig];
  isCpuWaiting: boolean;
  onAction: (action: PlayerAction) => void;
  onOpenDiscards: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
}

interface ZoomedCardState {
  cardId: OffenseCardId | DefenseCardId;
  cardUid?: string;
  deck: 'offense' | 'defense';
  team: TeamConfig;
}

export const ClashArena: React.FC<ClashArenaProps> = ({
  view,
  teams,
  isCpuWaiting,
  onAction,
  onOpenDiscards,
  onRematch,
  onBackToLobby,
}) => {
  const { teams: allTeams } = useTeams();
  const [zoomed, setZoomed] = useState<ZoomedCardState | null>(null);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  const me = view.myIndex;
  const isMyOffense = view.attacker === me;
  const isMyDefense = view.defender === me;
  const relZone = toRelZone(view.discZone, view.attacker);

  const lastOffDiscard =
    view.offenseDiscard.length > 0
      ? view.offenseDiscard[view.offenseDiscard.length - 1]
      : null;
  const lastDefDiscard =
    view.defenseDiscard.length > 0
      ? view.defenseDiscard[view.defenseDiscard.length - 1]
      : null;
  const lastOffArt = lastOffDiscard
    ? resolveCardArt(teams[view.attacker], lastOffDiscard.typeId, lastOffDiscard.uid, allTeams)
    : null;
  const lastDefArt = lastDefDiscard
    ? resolveCardArt(teams[view.defender], lastDefDiscard.typeId, lastDefDiscard.uid, allTeams)
    : null;

  const showingPending = view.pendingOffenseCard !== null;
  const displayOffCardId: OffenseCardId | null = showingPending
    ? view.pendingOffenseCard!.typeId
    : view.lastClash
      ? view.lastClash.offenseCard
      : null;
  const displayOffUid: string | undefined = showingPending
    ? view.pendingOffenseCard?.uid
    : view.lastClash?.offenseUid;
  const displayDefCardId: DefenseCardId | null = showingPending
    ? view.pendingDefenseCard?.typeId ?? null
    : view.lastClash
      ? view.lastClash.defenseCard
      : null;
  const displayDefUid: string | undefined = showingPending
    ? view.pendingDefenseCard?.uid
    : (view.lastClash?.defenseUid ?? undefined);
  const displayAttacker = showingPending
    ? view.attacker
    : view.lastClash
      ? view.lastClash.attacker
      : view.attacker;
  const displayDefender = showingPending
    ? view.defender
    : view.lastClash
      ? view.lastClash.defender
      : view.defender;

  const offTableArt = displayOffCardId
    ? resolveCardArt(teams[displayAttacker], displayOffCardId, displayOffUid, allTeams)
    : null;
  const defTableArt = displayDefCardId
    ? resolveCardArt(teams[displayDefender], displayDefCardId, displayDefUid, allTeams)
    : null;

  const stampStyles: Record<string, string> = {
    complete: 'border-emerald-400 bg-emerald-500/95 text-slate-950',
    score: 'border-amber-300 bg-amber-400 text-slate-950',
    turnover: 'border-rose-400 bg-rose-600 text-white',
    cancelled: 'border-sky-300 bg-sky-500 text-slate-950',
  };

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
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="rounded-2xl border-2 border-amber-400/70 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/40 p-6 text-center shadow-2xl"
      >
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
      </motion.div>
    );
  }

  const diceHighlight =
    view.lastRollEvent?.success === true
      ? 'success'
      : view.lastRollEvent?.success === false
        ? 'fail'
        : 'neutral';

  return (
    <>
      <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-3.5 shadow-2xl sm:p-4">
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
              {view.lastRollEvent && (
                <span className="rounded-md bg-slate-950/70 px-2 py-0.5 text-xs font-extrabold">
                  Dado: {view.lastRollEvent.value}
                  {view.lastRollEvent.needed !== undefined
                    ? ` (serve ${view.lastRollEvent.needed}+)`
                    : ''}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs opacity-90">{view.lastResolution.detail}</p>
          </div>
        )}

        {/* 3-Column Table: Offense Deck/Discard | Wide Hero Clash Table | Defense Deck/Discard */}
        <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[136px_1fr_136px]">
          {/* Left: Offense Deck + Discard Pile */}
          <button
            type="button"
            onClick={onOpenDiscards}
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-slate-950/70 p-2 text-left transition hover:border-rose-400/60 lg:flex-col lg:items-stretch"
            title="Clicca per vedere tutte le carte Attacco giocate"
          >
            <div className="flex items-center justify-between text-[10px] font-black text-rose-300 uppercase">
              <span>Attacco</span>
              <span>{view.offenseDeckCount}</span>
            </div>
            <div className="flex items-center gap-2 lg:flex-col lg:items-center">
              <div className="flex min-h-[54px] w-full items-center justify-center rounded-lg border border-dashed border-rose-500/40 bg-rose-950/20 px-1.5 py-1.5 text-center">
                {lastOffDiscard ? (
                  <div className="flex w-full items-center gap-1.5">
                    <img
                      src={lastOffArt?.src ?? `./cards/default/${lastOffDiscard.typeId}.jpg`}
                      alt={lastOffDiscard.typeId}
                      onError={(e) => {
                        if (lastOffArt) e.currentTarget.src = lastOffArt.defaultSrc;
                      }}
                      className="h-8 w-10 shrink-0 rounded object-cover object-[50%_20%] border border-rose-400/50"
                    />
                    <span className="truncate text-[10px] font-extrabold text-white">
                      {OFFENSE_CARDS[lastOffDiscard.typeId].name}
                    </span>
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500">Scarti vuoti</span>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-slate-300">
                <Layers className="h-3 w-3 text-rose-400" />
                {view.offenseDiscardCount}
              </span>
            </div>
          </button>

          {/* Center Hero Clash Arena */}
          <div className="relative rounded-2xl border border-slate-800 bg-slate-950/65 p-3 sm:p-4">
            {view.phase === 'PULL_ROLL' && (
              <div className="flex flex-col items-center gap-3 py-2 text-center">
                {isMyDefense && !isCpuWaiting ? (
                  <DiceRoller
                    label="Lancia il Pull (d6)"
                    sublabel="1: metà dif. · 2: metà off. · 3-5: End Zone · 6: Pull perfetto!"
                    lastRollEvent={view.lastRollEvent}
                    onRoll={() => onAction({ type: 'ROLL_PULL', player: me })}
                  />
                ) : (
                  <div className="flex items-center gap-4">
                    <Die3D
                      value={view.lastRollEvent?.value ?? null}
                      rollSeq={view.lastRollEvent?.seq ?? 0}
                      size={58}
                      highlight={diceHighlight}
                    />
                    <span className="text-sm font-semibold text-slate-300">
                      In attesa che {teams[view.defender].name} esegua il Pull...
                    </span>
                  </div>
                )}
              </div>
            )}

            {view.phase === 'PULL_6_CHOICE' && (
              <div className="space-y-3 py-1 text-center">
                <div className="flex items-center justify-center gap-3">
                  <Die3D
                    value={6}
                    rollSeq={view.lastRollEvent?.seq ?? 1}
                    size={52}
                    highlight="success"
                  />
                  <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
                    Pull perfetto da 6!
                  </span>
                </div>
                {isMyDefense && !isCpuWaiting ? (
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
                ) : (
                  <p className="text-sm text-slate-300">
                    {teams[view.defender].name} sta scegliendo tra Opzione A e Opzione B...
                  </p>
                )}
              </div>
            )}

            {view.phase === 'PULL_6_CATCH_ROLL' && (
              <div className="flex flex-col items-center gap-3 py-2 text-center">
                {isMyOffense && !isCpuWaiting ? (
                  <DiceRoller
                    label="Tira Ricezione Pull (3+)"
                    sublabel="1-2: Drop (Turnover) · 3-6: Presa sicura in End Zone"
                    lastRollEvent={view.lastRollEvent}
                    onRoll={() =>
                      onAction({ type: 'ROLL_PULL_CATCH', player: me })
                    }
                  />
                ) : (
                  <div className="flex items-center gap-4">
                    <Die3D
                      value={view.lastRollEvent?.value ?? null}
                      rollSeq={view.lastRollEvent?.seq ?? 0}
                      size={58}
                      highlight={diceHighlight}
                    />
                    <span className="text-sm font-semibold text-slate-300">
                      {teams[view.attacker].name} tira per ricevere il Pull...
                    </span>
                  </div>
                )}
              </div>
            )}

            {(view.phase === 'OFFENSE_PLAY' ||
              view.phase === 'DEFENSE_PLAY' ||
              view.phase === 'OFFENSE_ROLL') && (
              <div className="flex flex-col items-center gap-4">
                {/* Large Hero Cards Side-by-Side */}
                <div className="relative flex w-full flex-wrap items-start justify-center gap-3 sm:gap-5">
                  {/* Offense Slot */}
                  <div className="flex flex-col items-center">
                    <AnimatePresence mode="wait">
                      {displayOffCardId ? (
                        <motion.div
                          key={`off-${displayOffCardId}-${view.lastClash?.seq ?? 'pending'}`}
                          initial={{ y: 24, opacity: 0, scale: 0.9 }}
                          animate={{ y: 0, opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                        >
                          <GameCard
                            cardId={displayOffCardId}
                            cardUid={displayOffUid}
                            team={teams[displayAttacker]}
                            currentRelZone={relZone}
                            size="table"
                            zoomable
                            onClick={() =>
                              setZoomed({
                                cardId: displayOffCardId,
                                cardUid: displayOffUid,
                                deck: 'offense',
                                team: teams[displayAttacker],
                              })
                            }
                          />
                        </motion.div>
                      ) : (
                        <div className="flex h-56 w-44 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-rose-500/40 bg-rose-950/20 p-3 text-center text-xs text-rose-200/80 sm:h-64 sm:w-56 md:w-64">
                          <Swords className="mb-2 h-7 w-7 opacity-70" />
                          <span>
                            {isMyOffense
                              ? 'Scegli un lancio dalla mano in basso'
                              : `Attesa lancio di ${teams[view.attacker].name}...`}
                          </span>
                        </div>
                      )}
                    </AnimatePresence>
                    {displayOffCardId && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold text-rose-200">
                        {showingPending && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                        <span>
                          {offTableArt?.playerName
                            ? `${offTableArt.playerName} — ${OFFENSE_CARDS[displayOffCardId].name}`
                            : OFFENSE_CARDS[displayOffCardId].name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="self-center rounded-full bg-slate-800 px-2.5 py-1 text-xs font-black text-amber-300 shadow">
                    VS
                  </div>

                  {/* Defense Slot */}
                  <div className="flex flex-col items-center">
                    <AnimatePresence mode="wait">
                      {displayDefCardId ? (
                        <motion.div
                          key={`def-${displayDefCardId}-${view.lastClash?.seq ?? 'pending'}`}
                          initial={{ y: -24, opacity: 0, scale: 0.9 }}
                          animate={{ y: 0, opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                        >
                          <GameCard
                            cardId={displayDefCardId}
                            cardUid={displayDefUid}
                            team={teams[displayDefender]}
                            size="table"
                            zoomable
                            onClick={() =>
                              setZoomed({
                                cardId: displayDefCardId,
                                cardUid: displayDefUid,
                                deck: 'defense',
                                team: teams[displayDefender],
                              })
                            }
                          />
                        </motion.div>
                      ) : !showingPending && view.lastClash ? (
                        <div className="flex h-56 w-44 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-amber-400/40 bg-amber-500/10 p-3 text-center text-xs font-bold text-amber-200 sm:h-64 sm:w-56 md:w-64">
                          <span>Free Throw concesso!</span>
                          <span className="mt-1 text-[10px] font-normal text-slate-300">
                            Nessuna carta difesa giocata
                          </span>
                        </div>
                      ) : (
                        <div className="flex h-56 w-44 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-500/40 bg-sky-950/20 p-3 text-center text-xs text-sky-200/80 sm:h-64 sm:w-56 md:w-64">
                          <Shield className="mb-2 h-7 w-7 opacity-70" />
                          <span>
                            {view.phase === 'DEFENSE_PLAY'
                              ? isMyDefense
                                ? view.isFreeThrowClash
                                  ? 'Free Throw! Layout D, Travel o Passa'
                                  : 'Scegli una carta Difesa'
                                : `Attesa risposta di ${teams[view.defender].name}...`
                              : 'Slot Difesa'}
                          </span>
                        </div>
                      )}
                    </AnimatePresence>
                    {displayDefCardId && (
                      <div className="mt-1.5 text-[11px] font-bold text-sky-200">
                        {defTableArt?.playerName
                          ? `${defTableArt.playerName} — ${DEFENSE_CARDS[displayDefCardId].name}`
                          : DEFENSE_CARDS[displayDefCardId].name}
                      </div>
                    )}
                  </div>

                  {/* Outcome Stamp over last resolved clash */}
                  {!showingPending && view.lastClash && (
                    <motion.div
                      key={`stamp-${view.lastClash.seq}`}
                      initial={{ scale: 1.5, opacity: 0, rotate: -14 }}
                      animate={{ scale: 1, opacity: 1, rotate: -5 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                      className={`pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 rounded-lg border-2 px-3.5 py-1 text-xs font-black tracking-wider uppercase shadow-xl ${
                        stampStyles[view.lastClash.outcome]
                      }`}
                    >
                      {view.lastClash.badge}
                    </motion.div>
                  )}
                </div>

                {/* Action Strip BELOW the large cards so images never get squeezed */}
                <div className="flex w-full flex-col items-center justify-center gap-3 border-t border-slate-800/80 pt-3 text-center">
                  {view.phase === 'OFFENSE_ROLL' &&
                  view.pendingOffenseCard &&
                  view.pendingDefenseCard &&
                  view.pendingNeededRoll !== null ? (
                    <div className="flex flex-wrap items-center justify-center gap-4">
                      <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2 text-xs text-slate-200">
                        <div>
                          SC (
                          {getOffenseSkillCoefficient(
                            view.pendingOffenseCard.typeId,
                            relZone,
                          )}
                          ) + DC (
                          {(() => {
                            const offId = view.pendingOffenseCard.typeId;
                            const defDef =
                              DEFENSE_CARDS[view.pendingDefenseCard.typeId];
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
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          1 = Handblock (stessa zona) · 2+ sotto soglia = Turnover in ricezione
                        </div>
                      </div>

                      {isMyOffense && !isCpuWaiting ? (
                        <DiceRoller
                          label={`Lancia dado (serve ${view.pendingNeededRoll}+)`}
                          lastRollEvent={view.lastRollEvent}
                          onRoll={() =>
                            onAction({ type: 'ROLL_OFFENSE_THROW', player: me })
                          }
                        />
                      ) : (
                        <div className="flex items-center gap-3">
                          <Die3D
                            value={view.lastRollEvent?.value ?? null}
                            rollSeq={view.lastRollEvent?.seq ?? 0}
                            size={52}
                            highlight={diceHighlight}
                          />
                          <p className="text-xs font-semibold text-slate-300">
                            {teams[view.attacker].name} sta tirando il dado...
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {view.lastRollEvent && (
                        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2">
                          <Die3D
                            value={view.lastRollEvent.value}
                            rollSeq={view.lastRollEvent.seq}
                            size={44}
                            highlight={diceHighlight}
                          />
                          <div className="text-left text-xs">
                            <div className="font-extrabold text-white">
                              {view.lastRollEvent.label}
                            </div>
                            {view.lastRollEvent.needed !== undefined && (
                              <div className="text-[11px] text-slate-400">
                                Soglia richiesta: {view.lastRollEvent.needed}+
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {view.phase === 'DEFENSE_PLAY' &&
                        isMyDefense &&
                        view.isFreeThrowClash &&
                        !isCpuWaiting && (
                          <button
                            type="button"
                            onClick={() =>
                              onAction({ type: 'PASS_FREE_THROW', player: me })
                            }
                            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-400/20 px-4 py-2.5 text-xs font-black text-amber-200 transition hover:bg-amber-400/30"
                          >
                            <SkipForward className="h-4 w-4" />
                            Passa (concedi il Free Throw senza scartare)
                          </button>
                        )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Defense Deck + Discard Pile */}
          <button
            type="button"
            onClick={onOpenDiscards}
            className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-slate-950/70 p-2 text-left transition hover:border-sky-400/60 lg:flex-col lg:items-stretch"
            title="Clicca per vedere tutte le carte Difesa giocate"
          >
            <div className="flex items-center justify-between text-[10px] font-black text-sky-300 uppercase">
              <span>Difesa</span>
              <span>{view.defenseDeckCount}</span>
            </div>
            <div className="flex items-center gap-2 lg:flex-col lg:items-center">
              <div className="flex min-h-[54px] w-full items-center justify-center rounded-lg border border-dashed border-sky-500/40 bg-sky-950/20 px-1.5 py-1.5 text-center">
                {lastDefDiscard ? (
                  <div className="flex w-full items-center gap-1.5">
                    <img
                      src={lastDefArt?.src ?? `./cards/default/${lastDefDiscard.typeId}.jpg`}
                      alt={lastDefDiscard.typeId}
                      onError={(e) => {
                        if (lastDefArt) e.currentTarget.src = lastDefArt.defaultSrc;
                      }}
                      className="h-8 w-10 shrink-0 rounded object-cover object-[50%_20%] border border-sky-400/50"
                    />
                    <span className="truncate text-[10px] font-extrabold text-white">
                      {DEFENSE_CARDS[lastDefDiscard.typeId].name}
                    </span>
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500">Scarti vuoti</span>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-slate-300">
                <Layers className="h-3 w-3 text-sky-400" />
                {view.defenseDiscardCount}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Lightbox zoom for inspecting played player photos */}
      <AnimatePresence>
        {zoomed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomed(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg overflow-hidden rounded-3xl border-4 bg-white text-slate-900 shadow-2xl"
              style={{
                borderColor: zoomed.deck === 'offense' ? '#e11d48' : '#2563eb',
              }}
            >
              <button
                type="button"
                onClick={() => setZoomed(null)}
                aria-label="Chiudi anteprima"
                className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/80 text-white shadow hover:bg-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
              {(() => {
                const art = resolveCardArt(zoomed.team, zoomed.cardId, zoomed.cardUid, allTeams);
                const def =
                  zoomed.deck === 'offense'
                    ? OFFENSE_CARDS[zoomed.cardId as OffenseCardId]
                    : DEFENSE_CARDS[zoomed.cardId as DefenseCardId];
                return (
                  <>
                    <div className="aspect-[4/3] w-full bg-slate-200">
                      <img
                        src={art.src}
                        alt={art.playerName ? `${art.playerName} — ${def.name}` : def.name}
                        onError={(e) => {
                          e.currentTarget.src = art.defaultSrc;
                        }}
                        className="h-full w-full object-cover object-[50%_20%]"
                      />
                    </div>
                    <div className="p-4 text-center">
                      {art.playerName && (
                        <div className="text-sm font-black tracking-wide text-amber-600 uppercase">
                          {art.playerName}
                        </div>
                      )}
                      <h3 className="text-xl font-black text-slate-900 uppercase">
                        {def.name}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {def.description}
                      </p>
                    </div>
                  </>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
