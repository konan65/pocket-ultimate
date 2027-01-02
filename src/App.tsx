import React, { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { tr } from './i18n';
import { useLang } from './i18n/useLang';
import { useTrapSong } from './audio/useTrapSong';
import { useWakeLock } from './useWakeLock';
import { useDiceReveal } from './diceReveal';
import { isSapuc } from './engine/cards';
import { getActingPlayer } from './engine/engine';
import { ActionLog } from './components/ActionLog';
import { AdminPage } from './components/AdminPage';
import { PhotoSubmitPage } from './components/PhotoSubmitPage';
import { DiscardModal } from './components/DiscardModal';
import { Footer } from './components/Footer';
import { Splash } from './menu/Splash';
import { SCORE_LIMIT, seriesInfo } from './network/series';
import { getKit } from './art/casts';
import { GoalCelebration } from './goal/GoalCelebration';
import { useGoalCelebration, type Goal } from './goal/useGoalCelebration';
import { GoalRollCloseUp } from './components/GoalRollCloseUp';
import { HotseatGate } from './components/HotseatGate';
import { Lobby } from './components/Lobby';
import { ConnectionLostDialog, LeaveDialog } from './components/MatchDialogs';
import { GameTable } from './components/GameTable';
import { OnlineRoom } from './components/OnlineRoom';
import { RulesModal } from './components/RulesModal';
import { getRoomFromUrl } from './network/invite';
import { useGameController } from './network/useGameController';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, useTeams } from './teams';
import { Tutorial } from './tutorial/Tutorial';
import { isTutorialSeen, markTutorialSeen } from './tutorial/progress';
import { soundEffects } from './utils/sound';
import { useMediaQuery } from './useMediaQuery';
import { startsOnTabletop } from './table/look';
import { TabletopTable } from './table/TabletopTable';
import { setMyCard } from './mycard/store';

/** Trial page, reached only from its link */
const MyCardPage = lazy(() => import('./mycard/MyCardPage').then((m) => ({ default: m.MyCardPage })));

function isAdminRouteActive(): boolean {
  const hash = window.location.hash.toLowerCase();
  if (hash === '#/admin' || hash === '#admin' || hash.startsWith('#/admin/')) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('admin') === '1';
}

function isSubmitRouteActive(): boolean {
  const hash = window.location.hash.toLowerCase();
  const baseHash = hash.split('?')[0];
  if (baseHash === '#/invia-foto' || baseHash === '#invia-foto') {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('submit') === '1';
}

const isMyCardRouteActive = (): boolean => /^#\/?crea-carta/.test(window.location.hash.toLowerCase());

export const App: React.FC = () => {
  // Every text is read while rendering: subscribing here refreshes the whole app
  useLang();
  const [adminMode, setAdminMode] = useState<boolean>(() => isAdminRouteActive());
  const [submitMode, setSubmitMode] = useState<boolean>(() => isSubmitRouteActive());

  const [myCardMode, setMyCardMode] = useState(isMyCardRouteActive);

  useEffect(() => {
    const onHashChange = () => {
      setMyCardMode(isMyCardRouteActive());
      setAdminMode(isAdminRouteActive());
      setSubmitMode(isSubmitRouteActive());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const exitAdmin = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('admin') === '1') {
      url.searchParams.delete('admin');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
    if (url.searchParams.get('submit') === '1') {
      url.searchParams.delete('submit');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
    if (window.location.hash) {
      window.location.hash = '';
    }
    setAdminMode(false);
    setSubmitMode(false);
    setMyCardMode(false);
    setMyCard(null);
  };

  const {
    match,
    view: latestView,
    connStatus,
    connError,
    roomCode,
    hotseatLocked,
    unlockHotseat,
    startLocalOrCpuGame,
    createOnlineRoom,
    openRoomLink,
    confirmGuestTeam,
    changeHostTeam,
    guestArrived,
    guestReady,
    hostKnown,
    joinBlocked,
    canRejoin,
    opponentLeft,
    dispatchAction,
    requestRematch,
    leaveMatch,
    onlineStarted,
    reconnect,
    clearError,
  } = useGameController();

  // Invite links go straight to the room, without showing the lobby first
  const openRoomLinkRef = useRef(openRoomLink);
  useLayoutEffect(() => {
    const code = getRoomFromUrl();
    if (code && !isAdminRouteActive() && !isSubmitRouteActive()) openRoomLinkRef.current(code);
  }, []);

  useWakeLock(match?.mode === 'online');

  // Text, sounds and table wait for the die to stop
  const latest = useMemo(() => latestView && { view: latestView }, [latestView]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const { shown, roll, verdict, finishRoll } = useDiceReveal(latest, goal !== null);
  const view = shown?.view ?? null;

  // Il caricamento con il logo si vede una volta sola, all'apertura (non con un invito a una stanza)
  const [splash, setSplash] = useState(() => !getRoomFromUrl() && !isAdminRouteActive() && !isSubmitRouteActive() && !isMyCardRouteActive());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [discardsOpen, setDiscardsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialSeen, setTutorialSeen] = useState(isTutorialSeen);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [muted, setMuted] = useState(false);
  const [tabletop, setTabletop] = useState(startsOnTabletop);
  // Made for upright screens: a phone on its side keeps the usual table
  const tallEnough = useMediaQuery('(min-height: 501px)');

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

  // Trigger audio + confetti when new rolls, cards, or clashes happen
  useEffect(() => {
    if (!view) return;

    if (view.pendingOffenseCard?.uid && view.pendingOffenseCard.uid !== lastPendingUidRef.current) {
      lastPendingUidRef.current = view.pendingOffenseCard.uid;
      soundEffects.cardPlay();
    } else if (!view.pendingOffenseCard) {
      lastPendingUidRef.current = null;
    }

    if (view.lastClash && view.lastClash.seq !== lastClashSeqRef.current) {
      lastClashSeqRef.current = view.lastClash.seq;
      const outcome = view.lastClash.outcome;
      if (outcome === 'turnover') {
        soundEffects.turnover();
      } else if (outcome === 'complete') {
        soundEffects.success();
      } else if (outcome === 'cancelled') {
        soundEffects.cardPlay();
      }
    }
  }, [view]);

  useGoalCelebration(view?.scores ?? null, match !== null, teams.some((t) => getKit(t.id)?.grin), isSapuc(view?.lastClash?.offenseUid), setGoal, (scorer) => {
    soundEffects.score();
    void confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.55 },
      colors: [teams[scorer].colors.primary, teams[scorer].colors.accent, '#ffffff'],
    });
  });

  useEffect(() => {
    if (roll) soundEffects.diceRoll(roll.ms, roll.goal);
  }, [roll]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEffects.setMuted(next);
  };

  useTrapSong(match ? view : null, [teams[0].id, teams[1].id], muted);

  const closeTutorial = () => {
    markTutorialSeen();
    setTutorialSeen(true);
    setTutorialOpen(false);
  };

  const leaveToLobby = () => {
    setConfirmLeave(false);
    leaveMatch();
  };

  // The lobby can be longer than the screen: start the match from the top
  const tableOpen = tutorialOpen || match !== null;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tableOpen]);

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

  if (submitMode) {
    return (
      <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/35 via-slate-950 to-slate-950 text-slate-100">
        <div className="flex-1">
          <PhotoSubmitPage onExit={exitAdmin} />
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
          onExit={closeTutorial}
          onPlayCpu={() => {
            closeTutorial();
            startLocalOrCpuGame('cpu', SCORE_LIMIT, [teams[0].id, teams[1].id]);
          }}
        />
      </div>
    );
  }

  if (myCardMode && !match) {
    return (
      <div className="min-h-dvh bg-pu-bg">
        <Suspense fallback={null}>
          <MyCardPage
            onExit={exitAdmin}
            onPlay={(teamId, cardId) => {
              const rival = teamId === DEFAULT_TEAM_P2.id ? DEFAULT_TEAM_P1.id : DEFAULT_TEAM_P2.id;
              startLocalOrCpuGame('cpu', SCORE_LIMIT, [teamId, rival], 1, cardId);
            }}
          />
        </Suspense>
      </div>
    );
  }

  if (!inActiveTable || !match || !view) {
    return (
      <div className="min-h-dvh bg-pu-bg font-pu text-pu-ink">
        {splash && <Splash onDone={() => setSplash(false)} />}
        <div>
          {match?.mode === 'online' && roomCode ? (
            <OnlineRoom
              role={match.role === 'guest' ? 'guest' : 'host'}
              roomCode={roomCode}
              config={match.config}
              connStatus={connStatus}
              error={connError}
              guestArrived={guestArrived}
              guestReady={guestReady}
              hostKnown={hostKnown}
              blocked={joinBlocked}
              canRejoin={canRejoin}
              onConfirmTeam={confirmGuestTeam}
              onChangeHostTeam={changeHostTeam}
              onLeave={leaveMatch}
            />
          ) : (
            <Lobby
              tutorialSeen={tutorialSeen}
              onOpenTutorial={() => setTutorialOpen(true)}
              connError={connError}
              onStartCpu={(limit, teamIds, bestOf) => startLocalOrCpuGame('cpu', limit, teamIds, bestOf)}
              onStartLocal={(limit, teamIds, bestOf) => startLocalOrCpuGame('local', limit, teamIds, bestOf)}
              onCreateOnline={createOnlineRoom}
              onResumeOnline={openRoomLink}
              onJoinOnline={openRoomLink}
              onOpenRules={() => setRulesOpen(true)}
            />
          )}
        </div>
        {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      </div>
    );
  }

  const me = view.myIndex;

  const actingPlayer = getActingPlayer(view);

  const actingRoleLabel = (() => {
    switch (view.phase) {
      case 'PULL_ROLL':
        return tr('Eseguire il Pull (Difesa)', 'Throw the pull (defense)');
      case 'PULL_6_CHOICE':
        return tr('Scegliere come usare il Pull (Difesa)', 'Choose how to use the pull (defense)');
      case 'PULL_6_CATCH_ROLL':
        return tr('Ricevere il Pull (Attacco)', 'Catch the pull (offense)');
      case 'OFFENSE_PLAY':
        return tr('Giocare una carta Attacco', 'Play an offense card');
      case 'DEFENSE_PLAY':
        return tr('Giocare una carta Difesa', 'Play a defense card');
      case 'OFFENSE_ROLL':
        return tr('Tirare il dado per completare il lancio', 'Roll to complete the throw');
      case 'GAME_OVER':
        return tr('Fine partita', 'Match over');
    }
  })();

  const isOver = actingPlayer === null;
  const offline = match.mode === 'online' && connStatus !== 'connected' && !isOver;
  const requestLeave = () => (isOver ? leaveToLobby() : setConfirmLeave(true));

  const table = {
    view,
    teams,
    rolling: roll,
    covered: verdict !== null || goal !== null || (match.mode === 'local' && hotseatLocked),
    offline,
    error: offline ? null : connError,
    muted,
    onAction: dispatchAction,
    onRematch: requestRematch,
    onBackToLobby: leaveToLobby,
    onDismissError: clearError,
    onToggleMute: handleToggleMute,
    onOpenDiscards: () => setDiscardsOpen(true),
    onOpenLog: () => setLogOpen(true),
    onOpenRules: () => setRulesOpen(true),
    onLeave: requestLeave,
    series: seriesInfo(match.config),
  };

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/35 via-slate-950 to-slate-950 text-slate-100">
      {tabletop && tallEnough ? (
        <TabletopTable {...table} onUseClassic={() => setTabletop(false)} />
      ) : (
        <GameTable {...table} />
      )}

      {(roll?.goal ? roll : verdict) && (
        <GoalRollCloseUp
          key={(roll ?? verdict)!.event.seq}
          roll={(roll ?? verdict)!}
          landed={!roll}
          team={teams[(roll ?? verdict)!.event.roller]}
          onSkip={finishRoll}
        />
      )}

      {goal && !verdict && (
        <GoalCelebration goal={goal} teams={teams} onDone={() => setGoal(null)} />
      )}

      {offline && !confirmLeave && (
        <ConnectionLostDialog
          isGuest={match.role === 'guest'}
          opponentLeft={opponentLeft}
          replaced={joinBlocked && !opponentLeft && match.role === 'guest' ? connError : null}
          roomCode={roomCode}
          onReconnect={reconnect}
          onLeave={requestLeave}
          onClose={leaveToLobby}
        />
      )}
      {confirmLeave && (
        <LeaveDialog onLeave={leaveToLobby} onStay={() => setConfirmLeave(false)} />
      )}

      {match.mode === 'local' && hotseatLocked && !roll && !verdict && view.phase !== 'GAME_OVER' && (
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
    </div>
  );
};

export default App;
