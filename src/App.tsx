import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Shield, Swords } from 'lucide-react';
import {
  getActingPlayer,
  isDefenseCardPlayable,
  isOffenseCardPlayable,
  toRelZone,
} from './engine/engine';
import { ActionLog } from './components/ActionLog';
import { AdminPage } from './components/AdminPage';
import { ClashArena } from './components/ClashArena';
import { DiscardModal } from './components/DiscardModal';
import { FieldBoard } from './components/FieldBoard';
import { Footer } from './components/Footer';
import { GameCard } from './components/GameCard';
import { HotseatGate } from './components/HotseatGate';
import { Lobby } from './components/Lobby';
import { ConnectionLostDialog, LeaveDialog } from './components/MatchDialogs';
import { MobileTable } from './components/MobileTable';
import { RulesModal } from './components/RulesModal';
import { Scoreboard } from './components/Scoreboard';
import { TurnBanner } from './components/TurnBanner';
import { useGameController } from './network/useGameController';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, useTeams } from './teams';
import { useMediaQuery } from './useMediaQuery';
import { Tutorial } from './tutorial/Tutorial';
import { TutorialInvite } from './tutorial/TutorialInvite';
import { isTutorialSeen, markTutorialSeen } from './tutorial/progress';
import { soundEffects } from './utils/sound';

function isAdminRouteActive(): boolean {
  const hash = window.location.hash.toLowerCase();
  if (hash === '#/admin' || hash === '#admin' || hash.startsWith('#/admin/')) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('admin') === '1';
}

export const App: React.FC = () => {
  const [adminMode, setAdminMode] = useState<boolean>(() => isAdminRouteActive());

  useEffect(() => {
    const onHashChange = () => setAdminMode(isAdminRouteActive());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const exitAdmin = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('admin') === '1') {
      url.searchParams.delete('admin');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
    if (window.location.hash) {
      window.location.hash = '';
    }
    setAdminMode(false);
  };

  const {
    match,
    view,
    connStatus,
    connError,
    roomCode,
    hotseatLocked,
    unlockHotseat,
    startLocalOrCpuGame,
    createOnlineRoom,
    joinOnlineRoom,
    dispatchAction,
    requestRematch,
    leaveMatch,
    onlineStarted,
    reconnect,
    clearError,
  } = useGameController();

  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [discardsOpen, setDiscardsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialSeen, setTutorialSeen] = useState(isTutorialSeen);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [muted, setMuted] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px) and (min-height: 501px)');
  const [handTab, setHandTab] = useState<'offense' | 'defense'>('offense');

  const lastRollSeqRef = useRef<number>(0);
  const lastClashSeqRef = useRef<number>(0);
  const lastPendingUidRef = useRef<string | null>(null);

  const { getTeamById } = useTeams();

  const teams = useMemo(() => {
    if (!match) return [DEFAULT_TEAM_P1, DEFAULT_TEAM_P2] as const;
    return [
      getTeamById(match.config.teamIds[0]),
      getTeamById(match.config.teamIds[1]),
    ] as const;
  }, [match, getTeamById]);

  // Auto-focus the hand tab that matches the player's current role
  const myRoleIsOffense = view ? view.attacker === view.myIndex : true;
  useEffect(() => {
    if (!view) return;
    setHandTab(view.attacker === view.myIndex ? 'offense' : 'defense');
  }, [view?.attacker, view?.myIndex, view?.phase]);

  // Trigger audio + confetti when new rolls, cards, or clashes happen
  useEffect(() => {
    if (!view) return;

    if (view.pendingOffenseCard?.uid && view.pendingOffenseCard.uid !== lastPendingUidRef.current) {
      lastPendingUidRef.current = view.pendingOffenseCard.uid;
      soundEffects.cardPlay();
    } else if (!view.pendingOffenseCard) {
      lastPendingUidRef.current = null;
    }

    if (view.lastRollEvent && view.lastRollEvent.seq !== lastRollSeqRef.current) {
      lastRollSeqRef.current = view.lastRollEvent.seq;
      soundEffects.diceRoll();
    }

    if (view.lastClash && view.lastClash.seq !== lastClashSeqRef.current) {
      lastClashSeqRef.current = view.lastClash.seq;
      const outcome = view.lastClash.outcome;
      if (outcome === 'score') {
        soundEffects.score();
        const scorerTeam = teams[view.lastClash.attacker];
        confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.55 },
          colors: [scorerTeam.colors.primary, scorerTeam.colors.accent, '#ffffff'],
        });
      } else if (outcome === 'turnover') {
        soundEffects.turnover();
      } else if (outcome === 'complete') {
        soundEffects.success();
      } else if (outcome === 'cancelled') {
        soundEffects.cardPlay();
      }
    }
  }, [view, teams]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEffects.setMuted(next);
  };

  const closeTutorial = () => {
    markTutorialSeen();
    setTutorialSeen(true);
    setTutorialOpen(false);
  };

  const leaveToLobby = () => {
    setConfirmLeave(false);
    leaveMatch();
  };

  if (adminMode) {
    return (
      <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950 text-slate-100">
        <div className="flex-1">
          <AdminPage onExit={exitAdmin} />
        </div>
        <Footer />
      </div>
    );
  }

  // Online matches reach the table once both players are in, and stay there if one drops
  const inActiveTable =
    match !== null &&
    view !== null &&
    (match.mode !== 'online' || onlineStarted);

  if (tutorialOpen) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <Tutorial
          isDesktop={isDesktop}
          onExit={closeTutorial}
          onPlayCpu={() => {
            closeTutorial();
            startLocalOrCpuGame('cpu', 5, [teams[0].id, teams[1].id]);
          }}
        />
      </div>
    );
  }

  if (!inActiveTable || !match || !view) {
    return (
      <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/45 via-slate-950 to-slate-950 text-slate-100">
        <div className="flex-1">
          {/* Not while a room is open: the tutorial would hide the opponent arriving */}
          {!match && (
            <TutorialInvite seen={tutorialSeen} onStart={() => setTutorialOpen(true)} />
          )}
          <Lobby
            connStatus={connStatus}
            connError={connError}
            roomCode={roomCode}
            isJoining={match?.role === 'guest'}
            onStartCpu={(limit, teamIds) => startLocalOrCpuGame('cpu', limit, teamIds)}
            onStartLocal={(limit, teamIds) => startLocalOrCpuGame('local', limit, teamIds)}
            onCreateOnline={createOnlineRoom}
            onJoinOnline={joinOnlineRoom}
            onCancelOnline={leaveMatch}
            onOpenRules={() => setRulesOpen(true)}
          />
        </div>
        <Footer />
        {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      </div>
    );
  }

  const me = view.myIndex;
  const relZone = toRelZone(view.discZone, view.attacker);
  const isMyOffensePlay = view.phase === 'OFFENSE_PLAY' && view.attacker === me;
  const isMyDefensePlay = view.phase === 'DEFENSE_PLAY' && view.defender === me;

  const actingPlayer = getActingPlayer(view);
  const isCpuWaiting = match.mode === 'cpu' && actingPlayer === 1;

  const actingRoleLabel = (() => {
    switch (view.phase) {
      case 'PULL_ROLL':
        return 'Eseguire il Pull (Difesa)';
      case 'PULL_6_CHOICE':
        return 'Scegliere Opzione A o B sul Pull (Difesa)';
      case 'PULL_6_CATCH_ROLL':
        return 'Ricevere il Pull (Attacco)';
      case 'OFFENSE_PLAY':
        return 'Giocare una carta Attacco';
      case 'DEFENSE_PLAY':
        return 'Giocare una carta Difesa';
      case 'OFFENSE_ROLL':
        return 'Tirare il dado per completare il lancio';
      case 'GAME_OVER':
        return 'Fine partita';
    }
  })();

  const isOver = actingPlayer === null;
  const offline = match.mode === 'online' && connStatus !== 'connected' && !isOver;
  const requestLeave = () => (isOver ? leaveToLobby() : setConfirmLeave(true));

  const showingOffenseTab = handTab === 'offense';

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/35 via-slate-950 to-slate-950 text-slate-100">
      {isDesktop ? (
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-3.5 px-3 py-3.5 sm:px-5 sm:py-5">
        <Scoreboard
          view={view}
          teams={[teams[0], teams[1]]}
          mode={match.mode}
          connStatus={connStatus}
          roomCode={roomCode}
          actingPlayer={actingPlayer}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenDiscards={() => setDiscardsOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onToggleLog={() => setLogOpen((v) => !v)}
          onLeave={requestLeave}
        />

        {connError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200">
            {connError}
          </div>
        )}

        <FieldBoard
          discZone={view.discZone}
          prevDiscZone={view.prevDiscZone}
          attacker={view.attacker}
          trapped={view.trapped}
          freeThrowActive={view.freeThrowActive}
          teams={[teams[0], teams[1]]}
        />

        <TurnBanner
          view={view}
          teams={[teams[0], teams[1]]}
          mode={match.mode}
          actingPlayer={actingPlayer}
        />

        <ClashArena
          view={view}
          teams={[teams[0], teams[1]]}
          isCpuWaiting={isCpuWaiting}
          onAction={dispatchAction}
          onOpenDiscards={() => setDiscardsOpen(true)}
          onRematch={requestRematch}
          onBackToLobby={leaveMatch}
        />

        {/* Focused Single-Hand Dock with 1-Click Peek Switcher */}
        <section
          className={`rounded-2xl border-2 p-3.5 transition-all sm:p-4 ${
            showingOffenseTab
              ? isMyOffensePlay
                ? 'border-rose-400/80 bg-rose-950/25 shadow-xl shadow-rose-500/10'
                : 'border-slate-800 bg-slate-900/80'
              : isMyDefensePlay
                ? 'border-sky-400/80 bg-sky-950/25 shadow-xl shadow-sky-500/10'
                : 'border-slate-800 bg-slate-900/80'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {/* Tabs */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHandTab('offense')}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-black tracking-wide uppercase transition ${
                  showingOffenseTab
                    ? 'border-rose-400 bg-rose-500/25 text-white shadow'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Swords className="h-4 w-4 text-rose-400" />
                <span>Mano Attacco ({view.myHand.offense.length})</span>
                {myRoleIsOffense && (
                  <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9px] text-white">
                    Attiva
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setHandTab('defense')}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-black tracking-wide uppercase transition ${
                  !showingOffenseTab
                    ? 'border-sky-400 bg-sky-500/25 text-white shadow'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Shield className="h-4 w-4 text-sky-400" />
                <span>Mano Difesa ({view.myHand.defense.length})</span>
                {!myRoleIsOffense && (
                  <span className="rounded bg-sky-500 px-1.5 py-0.5 text-[9px] text-white">
                    Attiva
                  </span>
                )}
              </button>
            </div>

            {/* Active instruction chip */}
            <div className="text-xs font-bold">
              {showingOffenseTab ? (
                isMyOffensePlay ? (
                  <span className="rounded-full bg-rose-500/25 px-3 py-1 text-rose-200 ring-1 ring-rose-400/50">
                    {view.trapped
                      ? 'Sideline Trap: gioca solo una carta Break!'
                      : 'Clicca una carta per lanciare'}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {myRoleIsOffense
                      ? 'In attesa della risoluzione sul tavolo'
                      : 'Sei in difesa: passa alla Mano Difesa per rispondere'}
                  </span>
                )
              ) : isMyDefensePlay ? (
                <span className="rounded-full bg-sky-500/25 px-3 py-1 text-sky-200 ring-1 ring-sky-400/50">
                  {view.isFreeThrowClash
                    ? 'Free Throw: solo Layout D, Travel o Passa'
                    : 'Clicca una carta per difendere'}
                </span>
              ) : (
                <span className="text-slate-400">
                  {!myRoleIsOffense
                    ? 'In attesa del lancio dell’attacco'
                    : 'Sei in attacco: passa alla Mano Attacco per lanciare'}
                </span>
              )}
            </div>
          </div>

          {/* Cards row */}
          {showingOffenseTab ? (
            <div className="flex flex-wrap justify-center gap-3 sm:justify-start">
              {view.myHand.offense.map((card) => {
                const canPlay =
                  isMyOffensePlay && isOffenseCardPlayable(card.typeId, view.trapped);
                return (
                  <GameCard
                    key={card.uid}
                    cardId={card.typeId}
                    cardUid={card.uid}
                    team={teams[me]}
                    currentRelZone={relZone}
                    playable={canPlay}
                    disabled={isMyOffensePlay && !canPlay}
                    onClick={
                      canPlay
                        ? () => {
                            soundEffects.cardPlay();
                            dispatchAction({
                              type: 'PLAY_OFFENSE_CARD',
                              player: me,
                              cardUid: card.uid,
                            });
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap justify-center gap-3 sm:justify-start">
              {view.myHand.defense.map((card) => {
                const canPlay =
                  isMyDefensePlay && isDefenseCardPlayable(card.typeId, view.isFreeThrowClash);
                return (
                  <GameCard
                    key={card.uid}
                    cardId={card.typeId}
                    cardUid={card.uid}
                    team={teams[me]}
                    playable={canPlay}
                    disabled={isMyDefensePlay && !canPlay}
                    onClick={
                      canPlay
                        ? () => {
                            soundEffects.cardPlay();
                            dispatchAction({
                              type: 'PLAY_DEFENSE_CARD',
                              player: me,
                              cardUid: card.uid,
                            });
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
      ) : (
        <MobileTable
          view={view}
          teams={teams}
          offline={offline}
          error={offline ? null : connError}
          muted={muted}
          onAction={dispatchAction}
          onRematch={requestRematch}
          onBackToLobby={leaveToLobby}
          onDismissError={clearError}
          onToggleMute={handleToggleMute}
          onOpenDiscards={() => setDiscardsOpen(true)}
          onOpenLog={() => setLogOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onLeave={requestLeave}
        />
      )}

      {offline && !confirmLeave && (
        <ConnectionLostDialog
          isGuest={match.role === 'guest'}
          connecting={connStatus === 'connecting'}
          error={connError}
          roomCode={roomCode}
          onReconnect={reconnect}
          onLeave={requestLeave}
        />
      )}
      {confirmLeave && (
        <LeaveDialog onLeave={leaveToLobby} onStay={() => setConfirmLeave(false)} />
      )}

      {match.mode === 'local' && hotseatLocked && view.phase !== 'GAME_OVER' && (
        <HotseatGate
          activeTeam={teams[me]}
          roleLabel={actingRoleLabel}
          onUnlock={unlockHotseat}
        />
      )}

      {discardsOpen && (
        <DiscardModal
          offenseDiscard={view.offenseDiscard}
          defenseDiscard={view.defenseDiscard}
          offenseDeckCount={view.offenseDeckCount}
          defenseDeckCount={view.defenseDeckCount}
          teams={[teams[0], teams[1]]}
          onClose={() => setDiscardsOpen(false)}
        />
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      {logOpen && (
        <ActionLog entries={view.log} teams={teams} onClose={() => setLogOpen(false)} />
      )}
      {isDesktop && <Footer />}
    </div>
  );
};

export default App;
