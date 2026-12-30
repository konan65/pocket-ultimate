import { tr } from '../i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chooseBotAction } from '../engine/bot';
import { getRollMs } from '../diceReveal';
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
import { clearHostedRoom, loadHostedRoom, saveHostedRoom, type HostedRoom } from './hostedRoom';
import { setRoomInUrl } from './invite';
import { PeerGameTransport, generateRoomCode, normalizeRoomCode } from './peerTransport';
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

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Tells apart two tabs of the same browser hosting the same room. */
const TAB_ID = newId();
const ROOM_CHANNEL = 'pocket-ultimate-room';

const GUEST_RETRY_MS = 4_000;

/** Guest: room and team of this tab, to survive a reload. */
interface Seat {
  code: string;
  teamId: string;
}
const SEAT_KEY = 'pocket-ultimate-seat';

function readSeat(): Seat | null {
  try {
    return JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null') as Seat | null;
  } catch {
    return null;
  }
}

function saveSeat(seat: Seat | null): void {
  try {
    if (seat) sessionStorage.setItem(SEAT_KEY, JSON.stringify(seat));
    else sessionStorage.removeItem(SEAT_KEY);
  } catch {
    // Storage blocked: after a reload the team is simply asked again
  }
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
  /** Null until the guest has picked a team */
  const guestTeamRef = useRef<string | null>(null);
  /** How long the last move keeps the die tumbling, zero if it was not a roll */
  const lastRollMsRef = useRef(0);
  const hostTokenRef = useRef<string>('');

  /** Host: an opponent opened the link and is picking a team */
  const [guestArrived, setGuestArrived] = useState(false);
  /** Guest: team confirmed, waiting for the table */
  const [guestReady, setGuestReady] = useState(false);
  /** Guest: the host has told who they are */
  const [hostKnown, setHostKnown] = useState(false);
  /** Guest: no point in trying again (room taken, or moved to another tab) */
  const [joinBlocked, setJoinBlocked] = useState(false);

  matchRef.current = match;
  const startedRef = useRef(false);
  startedRef.current = onlineStarted;
  /** Guest: true once the room has told which team is taken */
  const hostKnownRef = useRef(false);

  const cleanupTransport = useCallback(() => {
    if (transportRef.current) {
      transportRef.current.close();
      transportRef.current = null;
    }
    setConnStatus('idle');
    setConnError(null);
    setRoomCode(null);
    setOnlineStarted(false);
    setGuestArrived(false);
    setGuestReady(false);
    setHostKnown(false);
    setJoinBlocked(false);
    setRoomInUrl(null);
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
        lastRollMsRef.current =
          nextState.lastRollEvent?.seq !== current.lastRollEvent?.seq ? getRollMs(current) : 0;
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

    // The die is still tumbling on screen: answer once the result has been seen
    const rollMs = lastRollMsRef.current;
    const delayMs =
      rollMs +
      (      hostState.phase === 'DEFENSE_PLAY'
        ? 1000
        : hostState.phase === 'OFFENSE_ROLL' || hostState.phase === 'PULL_ROLL'
          ? 900
          : 1150);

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

  const openHostedRoom = useCallback(
    ({ code, token, config, state, started }: Omit<HostedRoom, 'savedAt'>) => {
      cleanupTransport();
      hostTokenRef.current = token;

      const transport = new PeerGameTransport({
        onStatusChange: (status, err) => {
          setConnStatus(status);
          if (err) setConnError(err);
        },
        onGuestsWaiting: (count) => setGuestArrived(count > 0),
        getLobbyInfo: () =>
          matchRef.current ? { type: 'LOBBY_INFO', config: matchRef.current.config } : null,
        onMessage: (msg: NetworkMessage) => {
          if (msg.type === 'JOIN') {
            const currentMatch = matchRef.current;
            if (!currentMatch) return;
            // Both picked the same team at the same moment: the guest is asked for another one
            if (!startedRef.current && msg.teamId === currentMatch.config.teamIds[0]) {
              transport.send({ type: 'LOBBY_INFO', config: currentMatch.config });
              return;
            }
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
      transport.hostRoom(code, token);
      setRoomCode(code);
      setRoomInUrl(code);

      const newMatch: ActiveMatch = { mode: 'online', role: 'host', localPlayer: 0, config };
      setMatch(newMatch);
      matchRef.current = newMatch;
      commitHostState(state);
      setGuestView(null);
      setConnError(null);
      setOnlineStarted(started);

      // The same room may still be open in the tab the invite was sent from
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel(ROOM_CHANNEL);
        channel.postMessage({ code, tab: TAB_ID });
        channel.close();
      }
    },
    [cleanupTransport, commitHostState, executeHostAction, syncToGuest],
  );

  const createOnlineRoom = useCallback(
    (scoreLimit: number, hostTeamId: string) =>
      openHostedRoom({
        code: generateRoomCode(),
        token: newId(),
        config: {
          scoreLimit,
          teamIds: [hostTeamId || DEFAULT_TEAM_P1.id, DEFAULT_TEAM_P2.id],
        },
        state: createInitialGameState({ scoreLimit }),
        started: false,
      }),
    [openHostedRoom],
  );

  // Keep a copy of the hosted room, to get it back after a reload
  useEffect(() => {
    if (match?.mode !== 'online' || match.role !== 'host' || !hostState || !roomCode) return;
    saveHostedRoom({
      code: roomCode,
      token: hostTokenRef.current,
      config: match.config,
      state: hostState,
      started: onlineStarted,
    });
  }, [match, hostState, roomCode, onlineStarted]);

  const joinOnlineRoom = useCallback(
    (codeInput: string) => {
      cleanupTransport();
      guestTeamRef.current = null;
      if (!normalizeRoomCode(codeInput)) {
        setConnError(tr('Inserisci un codice stanza valido.', 'Enter a valid room code.'));
        return;
      }

      const transport = new PeerGameTransport({
        onStatusChange: (status, err) => {
          setConnStatus(status);
          if (err) setConnError(err);
          if (status === 'connected') setConnError(null);
          // The room answers with LOBBY_INFO: only then we know whether our team is free
          hostKnownRef.current = false;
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
          } else if (msg.type === 'LOBBY_INFO') {
            setHostKnown(true);
            hostKnownRef.current = true;
            const teamId = guestTeamRef.current;
            if (teamId && teamId === msg.config.teamIds[0] && !startedRef.current) {
              guestTeamRef.current = null;
              setGuestReady(false);
            } else if (teamId) {
              transport.send({ type: 'JOIN', teamId });
            }
            setMatch((current) => current && { ...current, config: msg.config });
          } else if (msg.type === 'ROOM_FULL' || msg.type === 'REPLACED') {
            setJoinBlocked(true);
            setConnError(
              msg.type === 'ROOM_FULL'
                ? tr('In questa stanza si sta già giocando.', 'A match is already being played in this room.')
                : tr('La partita continua in un’altra scheda.', 'The match goes on in another tab.'),
            );
            transport.close();
            setConnStatus('error');
          } else if (msg.type === 'ERROR') {
            setConnError(msg.message);
          }
        },
      });

      // Same tab reloaded during the match: straight back to the table, same team
      const seat = readSeat();
      if (seat && seat.code === normalizeRoomCode(codeInput)) {
        guestTeamRef.current = seat.teamId;
        setGuestReady(true);
      }

      transportRef.current = transport;
      transport.joinRoom(codeInput);
      setRoomCode(transport.roomCode);
      setRoomInUrl(transport.roomCode);
      setMatch({
        mode: 'online',
        role: 'guest',
        localPlayer: 1,
        config: {
          scoreLimit: 7,
          teamIds: [DEFAULT_TEAM_P1.id, DEFAULT_TEAM_P2.id],
        },
      });
      commitHostState(null);
      setGuestView(null);
      setConnError(null);
    },
    [cleanupTransport, commitHostState],
  );

  /** The invite link: back to our own room, or into the room of whoever sent it. */
  const openRoomLink = useCallback(
    (code: string) => {
      const hosted = loadHostedRoom(normalizeRoomCode(code));
      if (hosted) openHostedRoom(hosted);
      else joinOnlineRoom(code);
    },
    [joinOnlineRoom, openHostedRoom],
  );

  /** Guest only: team picked, sit down as soon as the host is there. */
  const confirmGuestTeam = useCallback((teamId: string) => {
    guestTeamRef.current = teamId;
    setGuestReady(true);
    const transport = transportRef.current;
    if (transport?.roomCode) saveSeat({ code: transport.roomCode, teamId });
    if (transport?.status === 'connected' && hostKnownRef.current) {
      transport.send({ type: 'JOIN', teamId });
    }
  }, []);

  /** Host only, before the match starts. */
  const changeHostTeam = useCallback((teamId: string) => {
    const current = matchRef.current;
    if (current?.role !== 'host' || startedRef.current) return;
    const next: ActiveMatch = {
      ...current,
      config: { ...current.config, teamIds: [teamId, current.config.teamIds[1]] },
    };
    matchRef.current = next;
    setMatch(next);
    transportRef.current?.refreshLobbyInfo();
  }, []);

  // The host is often still in the chat app when the invite is opened: keep knocking
  const isGuest = match?.role === 'guest';
  useEffect(() => {
    if (!isGuest || joinBlocked || (connStatus !== 'error' && connStatus !== 'disconnected')) return;
    const timer = window.setTimeout(() => {
      const transport = transportRef.current;
      if (transport?.roomCode) transport.joinRoom(transport.roomCode);
    }, GUEST_RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [isGuest, joinBlocked, connStatus]);

  /** Guest only: joins the same room again, keeping the table on screen meanwhile. */
  const reconnect = useCallback(() => {
    const transport = transportRef.current;
    if (matchRef.current?.role !== 'guest' || !transport?.roomCode) return;
    setConnError(null);
    setJoinBlocked(false);
    transport.joinRoom(transport.roomCode);
  }, []);

  // Phones suspend background tabs and drop WebRTC: recover when the player comes back.
  useEffect(() => {
    if (!onlineStarted || joinBlocked) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const status = transportRef.current?.status;
      if (status === 'disconnected' || status === 'error') reconnect();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [onlineStarted, joinBlocked, reconnect]);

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
    if (matchRef.current?.mode === 'online' && matchRef.current.role === 'host') clearHostedRoom();
    saveSeat(null);
    cleanupTransport();
    setMatch(null);
    commitHostState(null);
    setGuestView(null);
    setHotseatLocked(false);
  }, [cleanupTransport, commitHostState]);

  // Our room was opened again in another tab: that one is in charge now
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(ROOM_CHANNEL);
    channel.onmessage = ({ data }: MessageEvent<{ code: string; tab: string }>) => {
      if (data.tab === TAB_ID || matchRef.current?.role !== 'host') return;
      if (data.code !== transportRef.current?.roomCode) return;
      cleanupTransport();
      setMatch(null);
      commitHostState(null);
      setConnError(
        tr('La tua stanza è aperta in un’altra scheda.', 'Your room is open in another tab.'),
      );
    };
    return () => channel.close();
  }, [cleanupTransport, commitHostState]);

  // The public view to render: same object until the match really changes
  const view = useMemo<PublicPlayerView | null>(() => {
    if (!match) return null;
    if (match.role === 'guest') return guestView;
    if (!hostState) return null;
    return sanitizeStateForPlayer(hostState, match.mode === 'local' ? localActivePlayer : 0);
  }, [match, guestView, hostState, localActivePlayer]);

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
    guestArrived,
    guestReady,
    hostKnown,
    joinBlocked,
    createOnlineRoom,
    joinOnlineRoom,
    openRoomLink,
    confirmGuestTeam,
    changeHostTeam,
    dispatchAction,
    requestRematch,
    leaveMatch,
    clearError: () => setConnError(null),
  };
}
