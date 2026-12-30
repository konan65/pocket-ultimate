import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseBotAction } from '../engine/bot';
import {
  applyAction,
  createInitialGameState,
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

  const [connStatus, setConnStatus] = useState<ConnectionStatus>('idle');
  const [connError, setConnError] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);

  const transportRef = useRef<PeerGameTransport | null>(null);
  const hostStateRef = useRef<GameState | null>(null);
  const matchRef = useRef<ActiveMatch | null>(null);
  const guestTeamRef = useRef<string>(DEFAULT_TEAM_P2.id);

  hostStateRef.current = hostState;
  matchRef.current = match;

  const cleanupTransport = useCallback(() => {
    if (transportRef.current) {
      transportRef.current.close();
      transportRef.current = null;
    }
    setConnStatus('idle');
    setConnError(null);
    setRoomCode(null);
  }, []);

  useEffect(() => {
    return () => {
      transportRef.current?.close();
    };
  }, []);

  // Determine whose turn it is to act in a given GameState
  const getActingPlayer = useCallback((state: GameState): PlayerIndex | null => {
    switch (state.phase) {
      case 'PULL_ROLL':
      case 'PULL_6_CHOICE':
      case 'DEFENSE_PLAY':
        return state.defender;
      case 'PULL_6_CATCH_ROLL':
      case 'OFFENSE_PLAY':
      case 'OFFENSE_ROLL':
        return state.attacker;
      case 'GAME_OVER':
        return null;
    }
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
        setHostState(nextState);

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
        const msg = err instanceof Error ? err.message : 'Azione non valida.';
        setConnError(msg);
      }
    },
    [getActingPlayer, localActivePlayer, syncToGuest],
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
  }, [match, hostState, getActingPlayer, executeHostAction]);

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
      setHostState(initial);
      setGuestView(null);
      const firstActor = getActingPlayer(initial) ?? 0;
      setLocalActivePlayer(firstActor);
      setHotseatLocked(mode === 'local');
      setConnError(null);
    },
    [cleanupTransport, getActingPlayer],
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
            setHostState(currentState);
            hostStateRef.current = currentState;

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
            setHostState(fresh);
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
      setHostState(initial);
      setGuestView(null);
      setConnError(null);
    },
    [cleanupTransport, executeHostAction, syncToGuest],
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
      setHostState(null);
      setGuestView(null);
      setConnError(null);
    },
    [cleanupTransport],
  );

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
      setHostState(fresh);
      syncToGuest(fresh, activeMatch.config, true);
      return;
    }

    const fresh = createInitialGameState({
      scoreLimit: activeMatch.config.scoreLimit,
    });
    setHostState(fresh);
    const firstActor = getActingPlayer(fresh) ?? 0;
    setLocalActivePlayer(firstActor);
    setHotseatLocked(activeMatch.mode === 'local');
  }, [getActingPlayer, syncToGuest]);

  const leaveMatch = useCallback(() => {
    cleanupTransport();
    setMatch(null);
    setHostState(null);
    setGuestView(null);
    setHotseatLocked(false);
  }, [cleanupTransport]);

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
