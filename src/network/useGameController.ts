import { tr } from '../i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseBotAction } from '../engine/bot';
import {
  applyAction,
  createInitialGameState,
  getActingPlayer,
  sanitizeStateForPlayer,
} from '../engine/engine';
import type {
  GameState,
  PlayerAction,
  PlayerIndex,
  PublicPlayerView,
} from '../engine/types';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2 } from '../teams';
import { PeerGameTransport } from './peerTransport';
import type {
  ConnectionStatus,
  GameMode,
  LobbyConfig,
  NetworkMessage,
} from './types';

export interface ActiveMatch {
  mode: GameMode;
  role: 'host' | 'guest' | 'solo';
  localPlayer: PlayerIndex;
  config: LobbyConfig;
}

export function useGameController() {
  const [match, setMatch] = useState<ActiveMatch | null>(null);
  const [hostState, setHostState] = useState<GameState | null>(null);
  const [guestView, setGuestView] = useState<PublicPlayerView | null>(null);
  const [localActivePlayer, setLocalActivePlayer] = useState<PlayerIndex>(0);
  const [hotseatLocked, setHotseatLocked] = useState(false);
  /** Online only: true once both players have been synced at least once. */
  const [onlineStarted, setOnlineStarted] = useState(false);

  const [connStatus, setConnStatus] = useState<ConnectionStatus>('idle');
  const [connError, setConnError] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);

  const transportRef = useRef<PeerGameTransport | null>(null);
  const hostStateRef = useRef<GameState | null>(null);
  const matchRef = useRef<ActiveMatch | null>(null);
  const guestTeamRef = useRef<string>(DEFAULT_TEAM_P2.id);

  matchRef.current = match;

  const cleanupTransport = useCallback(() => {
    if (transportRef.current) {
      transportRef.current.close();
      transportRef.current = null;
    }
    setConnStatus('idle');
    setConnError(null);
    setRoomCode(null);
    setOnlineStarted(false);
  }, []);

  useEffect(() => {
    return () => {
      transportRef.current?.close();
    };
  }, []);

  /**
   * Updates the authoritative state. The ref is written synchronously so that two
   * actions received before the next render never work on the same stale state.
   */
  const commitHostState = useCallback((next: GameState | null) => {
    hostStateRef.current = next;
    setHostState(next);
  }, []);

  const syncToGuest = useCallback((nextState: GameState, config: LobbyConfig, isRematch = false) => {
    if (!transportRef.current) return;
    transportRef.current.send({
      type: isRematch ? 'REMATCH' : 'SYNC_STATE',
      view: sanitizeStateForPlayer(nextState, 1),
      config,
    });
  }, []);

  const executeHostAction = useCallback(
    (action: PlayerAction) => {
      const current = hostStateRef.current;
      const activeMatch = matchRef.current;
      if (!current || !activeMatch) return;

      try {
        const nextState = applyAction(current, action);
        commitHostState(nextState);
        setConnError(null);

        if (activeMatch.mode === 'online' && activeMatch.role === 'host') {
          syncToGuest(nextState, activeMatch.config);
        }

        if (activeMatch.mode === 'local') {
          const nextActor = getActingPlayer(nextState);
          if (nextActor !== null && nextActor !== localActivePlayer) {
            setLocalActivePlayer(nextActor);
            setHotseatLocked(true);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : tr('Azione non valida.', 'Invalid move.');
        setConnError(msg);
      }
    },
    [commitHostState, localActivePlayer, syncToGuest],
  );

  // CPU auto-turn effect with readable pacing so human sees card play, 3D die, and disc flight
  useEffect(() => {
    if (!match || match.mode !== 'cpu' || !hostState) return;
    if (hostState.phase === 'GAME_OVER') return;

    const acting = getActingPlayer(hostState);
    if (acting !== 1) return;

    const botAction = chooseBotAction(hostState, 1);
    if (!botAction) return;

    const delayMs =
      hostState.phase === 'DEFENSE_PLAY'
        ? 1000
        : hostState.phase === 'OFFENSE_ROLL' || hostState.phase === 'PULL_ROLL'
          ? 1250
          : 1150;

    const timer = window.setTimeout(() => {
      executeHostAction(botAction);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [match, hostState, executeHostAction]);

  const startLocalOrCpuGame = useCallback(
    (mode: 'cpu' | 'local', scoreLimit: number, teamIds: [string, string]) => {
      cleanupTransport();
      const initial = createInitialGameState({ scoreLimit });
      const newMatch: ActiveMatch = {
        mode,
        role: 'solo',
        localPlayer: 0,
        config: { scoreLimit, teamIds },
      };
      setMatch(newMatch);
      commitHostState(initial);
      setGuestView(null);
      const firstActor = getActingPlayer(initial) ?? 0;
      setLocalActivePlayer(firstActor);
      setHotseatLocked(mode === 'local');
      setConnError(null);
    },
    [cleanupTransport, commitHostState],
  );

  const createOnlineRoom = useCallback(
    (scoreLimit: number, hostTeamId: string) => {
      cleanupTransport();
      const config: LobbyConfig = {
        scoreLimit,
        teamIds: [hostTeamId || DEFAULT_TEAM_P1.id, DEFAULT_TEAM_P2.id],
      };

      const transport = new PeerGameTransport({
        onStatusChange: (status, err) => {
          setConnStatus(status);
          if (err) setConnError(err);
        },
        onMessage: (msg: NetworkMessage) => {
          if (msg.type === 'JOIN') {
            const currentMatch = matchRef.current;
            if (!currentMatch) return;
            const updatedConfig: LobbyConfig = {
              ...currentMatch.config,
              teamIds: [currentMatch.config.teamIds[0], msg.teamId || DEFAULT_TEAM_P2.id],
            };
            const updatedMatch: ActiveMatch = { ...currentMatch, config: updatedConfig };
            setMatch(updatedMatch);
            matchRef.current = updatedMatch;

            const currentState =
              hostStateRef.current ?? createInitialGameState({ scoreLimit: updatedConfig.scoreLimit });
            commitHostState(currentState);
            setOnlineStarted(true);
            setConnError(null);

            transport.send({
              type: 'SYNC_STATE',
              view: sanitizeStateForPlayer(currentState, 1),
              config: updatedConfig,
            });
          } else if (msg.type === 'ACTION') {
            if (msg.action.player !== 1) return;
            executeHostAction(msg.action);
          } else if (msg.type === 'REQUEST_REMATCH') {
            const currentMatch = matchRef.current;
            if (!currentMatch) return;
            const fresh = createInitialGameState({
              scoreLimit: currentMatch.config.scoreLimit,
            });
            commitHostState(fresh);
            syncToGuest(fresh, currentMatch.config, true);
          }
        },
      });

      transportRef.current = transport;
      const code = transport.hostRoom();
      setRoomCode(code);

      const initial = createInitialGameState({ scoreLimit });
      const newMatch: ActiveMatch = {
        mode: 'online',
        role: 'host',
        localPlayer: 0,
        config,
      };
      setMatch(newMatch);
      commitHostState(initial);
      setGuestView(null);
      setConnError(null);
    },
    [cleanupTransport, commitHostState, executeHostAction, syncToGuest],
  );

  const joinOnlineRoom = useCallback(
    (codeInput: string, guestTeamId: string) => {
      cleanupTransport();
      guestTeamRef.current = guestTeamId || DEFAULT_TEAM_P2.id;

      const transport = new PeerGameTransport({
        onStatusChange: (status, err) => {
          setConnStatus(status);
          if (err) setConnError(err);
          if (status === 'connected') {
            transport.send({ type: 'JOIN', teamId: guestTeamRef.current });
          }
        },
        onMessage: (msg: NetworkMessage) => {
          if (msg.type === 'SYNC_STATE' || msg.type === 'REMATCH') {
            setGuestView(msg.view);
            setOnlineStarted(true);
            setMatch({
              mode: 'online',
              role: 'guest',
              localPlayer: 1,
              config: msg.config,
            });
            setConnError(null);
          } else if (msg.type === 'ERROR') {
            setConnError(msg.message);
          }
        },
      });

      transportRef.current = transport;
      transport.joinRoom(codeInput);
      setRoomCode(transport.roomCode);
      setMatch({
        mode: 'online',
        role: 'guest',
        localPlayer: 1,
        config: {
          scoreLimit: 7,
          teamIds: [DEFAULT_TEAM_P1.id, guestTeamRef.current],
        },
      });
      commitHostState(null);
      setGuestView(null);
      setConnError(null);
    },
    [cleanupTransport, commitHostState],
  );

  /** Guest only: joins the same room again, keeping the table on screen meanwhile. */
  const reconnect = useCallback(() => {
    const transport = transportRef.current;
    if (matchRef.current?.role !== 'guest' || !transport?.roomCode) return;
    setConnError(null);
    transport.joinRoom(transport.roomCode);
  }, []);

  // Phones suspend background tabs and drop WebRTC: recover when the player comes back.
  useEffect(() => {
    if (!onlineStarted) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const status = transportRef.current?.status;
      if (status === 'disconnected' || status === 'error') reconnect();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [onlineStarted, reconnect]);

  const dispatchAction = useCallback(
    (action: PlayerAction) => {
      const activeMatch = matchRef.current;
      if (!activeMatch) return;

      if (activeMatch.mode === 'online' && activeMatch.role === 'guest') {
        transportRef.current?.send({ type: 'ACTION', action });
        return;
      }

      executeHostAction(action);
    },
    [executeHostAction],
  );

  const requestRematch = useCallback(() => {
    const activeMatch = matchRef.current;
    if (!activeMatch) return;

    if (activeMatch.mode === 'online') {
      if (activeMatch.role === 'guest') {
        transportRef.current?.send({ type: 'REQUEST_REMATCH' });
        return;
      }
      const fresh = createInitialGameState({
        scoreLimit: activeMatch.config.scoreLimit,
      });
      commitHostState(fresh);
      syncToGuest(fresh, activeMatch.config, true);
      return;
    }

    const fresh = createInitialGameState({
      scoreLimit: activeMatch.config.scoreLimit,
    });
    commitHostState(fresh);
    const firstActor = getActingPlayer(fresh) ?? 0;
    setLocalActivePlayer(firstActor);
    setHotseatLocked(activeMatch.mode === 'local');
  }, [commitHostState, syncToGuest]);

  const leaveMatch = useCallback(() => {
    cleanupTransport();
    setMatch(null);
    commitHostState(null);
    setGuestView(null);
    setHotseatLocked(false);
  }, [cleanupTransport, commitHostState]);

  // Compute the public view to render in the UI
  let view: PublicPlayerView | null = null;
  if (match) {
    if (match.role === 'guest') {
      view = guestView;
    } else if (hostState) {
      const perspective: PlayerIndex =
        match.mode === 'local' ? localActivePlayer : 0;
      view = sanitizeStateForPlayer(hostState, perspective);
    }
  }

  return {
    match,
    view,
    connStatus,
    connError,
    roomCode,
    hotseatLocked,
    onlineStarted,
    reconnect,
    unlockHotseat: () => setHotseatLocked(false),
    startLocalOrCpuGame,
    createOnlineRoom,
    joinOnlineRoom,
    dispatchAction,
    requestRematch,
    leaveMatch,
    clearError: () => setConnError(null),
  };
}
