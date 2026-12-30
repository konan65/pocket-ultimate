import React, { useMemo, useState } from 'react';
import { Shield, Swords } from 'lucide-react';
import { OFFENSE_CARDS } from './engine/cards';
import { toRelZone } from './engine/engine';
import { ActionLog } from './components/ActionLog';
import { ClashArena } from './components/ClashArena';
import { FieldBoard } from './components/FieldBoard';
import { GameCard } from './components/GameCard';
import { HotseatGate } from './components/HotseatGate';
import { Lobby } from './components/Lobby';
import { RulesModal } from './components/RulesModal';
import { Scoreboard } from './components/Scoreboard';
import { useGameController } from './network/useGameController';
import { getTeamById } from './teams';

export const App: React.FC = () => {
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
  } = useGameController();

  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const teams = useMemo(() => {
    if (!match) return [getTeamById('cotarica'), getTeamById('paganello-stars')] as const;
    return [
      getTeamById(match.config.teamIds[0]),
      getTeamById(match.config.teamIds[1]),
    ] as const;
  }, [match]);

  // Show Lobby if no active match or online connection hasn't synced yet
  const inActiveTable =
    match !== null &&
    view !== null &&
    (match.mode !== 'online' || connStatus === 'connected' || view.phase === 'GAME_OVER');

  if (!inActiveTable || !match || !view) {
    return (
      <>
        <Lobby
          connStatus={connStatus}
          connError={connError}
          roomCode={roomCode}
          onStartCpu={(limit, teamIds) => startLocalOrCpuGame('cpu', limit, teamIds)}
          onStartLocal={(limit, teamIds) => startLocalOrCpuGame('local', limit, teamIds)}
          onCreateOnline={createOnlineRoom}
          onJoinOnline={joinOnlineRoom}
          onCancelOnline={leaveMatch}
          onOpenRules={() => setRulesOpen(true)}
        />
        {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      </>
    );
  }

  const me = view.myIndex;
  const relZone = toRelZone(view.discZone, view.attacker);
  const isMyOffensePlay = view.phase === 'OFFENSE_PLAY' && view.attacker === me;
  const isMyDefensePlay = view.phase === 'DEFENSE_PLAY' && view.defender === me;
  const isCpuWaiting =
    match.mode === 'cpu' &&
    ((view.phase === 'PULL_ROLL' && view.defender === 1) ||
      (view.phase === 'PULL_6_CHOICE' && view.defender === 1) ||
      (view.phase === 'PULL_6_CATCH_ROLL' && view.attacker === 1) ||
      (view.phase === 'OFFENSE_PLAY' && view.attacker === 1) ||
      (view.phase === 'DEFENSE_PLAY' && view.defender === 1) ||
      (view.phase === 'OFFENSE_ROLL' && view.attacker === 1));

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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-5 sm:py-5">
        <Scoreboard
          view={view}
          teams={[teams[0], teams[1]]}
          mode={match.mode}
          connStatus={connStatus}
          roomCode={roomCode}
          onOpenRules={() => setRulesOpen(true)}
          onToggleLog={() => setLogOpen((v) => !v)}
          onLeave={leaveMatch}
        />

        {connError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200">
            {connError}
          </div>
        )}

        <FieldBoard
          discZone={view.discZone}
          attacker={view.attacker}
          trapped={view.trapped}
          freeThrowActive={view.freeThrowActive}
          teams={[teams[0], teams[1]]}
        />

        <ClashArena
          view={view}
          teams={[teams[0], teams[1]]}
          isCpuWaiting={isCpuWaiting}
          onAction={dispatchAction}
          onRematch={requestRematch}
          onBackToLobby={leaveMatch}
        />

        {/* Player Hands */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Offense Hand */}
          <div
            className={`rounded-2xl border p-3.5 transition ${
              isMyOffensePlay
                ? 'border-rose-500/70 bg-rose-950/20 shadow-lg shadow-rose-500/10'
                : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Swords className="h-4 w-4 text-rose-400" />
                <h3 className="text-xs font-black tracking-wider text-rose-200 uppercase">
                  Mano Attacco ({view.myHand.offense.length})
                </h3>
              </div>
              {isMyOffensePlay && (
                <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200">
                  {view.trapped ? 'Solo carte Break!' : 'Tocca a te'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 sm:justify-start">
              {view.myHand.offense.map((card) => {
                const isBreak = OFFENSE_CARDS[card.typeId].isBreakMark;
                const canPlay = isMyOffensePlay && (!view.trapped || isBreak);
                return (
                  <GameCard
                    key={card.uid}
                    cardId={card.typeId}
                    team={teams[me]}
                    currentRelZone={relZone}
                    playable={canPlay}
                    disabled={isMyOffensePlay && !canPlay}
                    onClick={
                      canPlay
                        ? () =>
                            dispatchAction({
                              type: 'PLAY_OFFENSE_CARD',
                              player: me,
                              cardUid: card.uid,
                            })
                        : undefined
                    }
                  />
                );
              })}
            </div>
          </div>

          {/* Defense Hand */}
          <div
            className={`rounded-2xl border p-3.5 transition ${
              isMyDefensePlay
                ? 'border-sky-500/70 bg-sky-950/20 shadow-lg shadow-sky-500/10'
                : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-sky-400" />
                <h3 className="text-xs font-black tracking-wider text-sky-200 uppercase">
                  Mano Difesa ({view.myHand.defense.length})
                </h3>
              </div>
              {isMyDefensePlay && (
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-200">
                  {view.isFreeThrowClash ? 'Solo Layout D / Travel' : 'Tocca a te'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 sm:justify-start">
              {view.myHand.defense.map((card) => {
                const allowedInFreeThrow =
                  card.typeId === 'layout_d' || card.typeId === 'travel';
                const canPlay =
                  isMyDefensePlay && (!view.isFreeThrowClash || allowedInFreeThrow);
                return (
                  <GameCard
                    key={card.uid}
                    cardId={card.typeId}
                    team={teams[me]}
                    playable={canPlay}
                    disabled={isMyDefensePlay && !canPlay}
                    onClick={
                      canPlay
                        ? () =>
                            dispatchAction({
                              type: 'PLAY_DEFENSE_CARD',
                              player: me,
                              cardUid: card.uid,
                            })
                        : undefined
                    }
                  />
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {match.mode === 'local' && hotseatLocked && view.phase !== 'GAME_OVER' && (
        <HotseatGate
          activeTeam={teams[me]}
          roleLabel={actingRoleLabel}
          onUnlock={unlockHotseat}
        />
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      {logOpen && (
        <ActionLog entries={view.log} onClose={() => setLogOpen(false)} />
      )}
    </div>
  );
};

export default App;
