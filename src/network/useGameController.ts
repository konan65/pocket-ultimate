import { tr } from '../i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chooseBotAction } from '../engine/bot';
import { PULL_FLIGHT_MS, getRollMs } from '../diceReveal';
import { FLIP_CHOSEN_MS, FLIP_MS } from '../flip/timing';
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
import {
  clearHostedRoom,
  loadHostedRoom,
  readSeat,
  saveHostedRoom,
  saveSeat,
  type HostedRoom,
} from './hostedRoom';
import { setRoomInUrl } from './invite';
import { PeerGameTransport, generateRoomCode, normalizeRoomCode } from './peerTransport';
import { configForNextGame, recordGameWin, withFormat, type BestOf } from './series';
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

const GUEST_RETRY_MS = 2_000;

const leftMessage = () =>
  tr('L’avversario ha lasciato la partita.', 'Your opponent has left the match.');

/** ?prova=sapuc puts the rare card in the opening hand, never in online matches. */
const isTryingSapuc = (): boolean =>
  new URLSearchParams(window.location.search).get('prova') === 'sapuc';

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
  /** Guest: why the room keeps us out. Only a taken seat is worth trying again. */
  const [joinBlocked, setJoinBlocked] = useState<false | 'full' | 'closed'>(false);
  /** Guest: the match had already started, there is a seat to go back to */
  const [canRejoin, setCanRejoin] = useState(false);
  /** The other player left on purpose */
  const [opponentLeft, setOpponentLeft] = useState(false);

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
    setCanRejoin(false);
    setOpponentLeft(false);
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
          nextState.lastRollEvent?.seq !== current.lastRollEvent?.seq ? getRollMs(current) + (current.phase === 'PULL_ROLL' ? PULL_FLIGHT_MS : 0) : 0;
        // The discs are still in the air, or the choice is being read
        if (current.phase === 'FLIP_CALL') lastRollMsRef.current = FLIP_MS + 900;
        if (current.phase === 'FLIP_CHOICE') lastRollMsRef.current = FLIP_CHOSEN_MS;
        commitHostState(nextState);
        setConnError(null);

        // A game of a series ends: the win is counted once, before the guest is told
        let config = activeMatch.config;
        if (nextState.phase === 'GAME_OVER' && current.phase !== 'GAME_OVER' && nextState.winner !== null) {
          const counted = recordGameWin(config, nextState.winner);
          if (counted !== config) {
            config = counted;
            const updated: ActiveMatch = { ...activeMatch, config };
            matchRef.current = updated;
            setMatch(updated);
          }
        }

        if (activeMatch.mode === 'online' && activeMatch.role === 'host') {
          syncToGuest(nextState, config);
        }

        if (activeMatch.mode === 'local' && nextState.phase === 'FLIP_CHOICE') {
          // Both are looking at the discs: who won chooses on this same screen
        } else if (activeMatch.mode === 'local' && current.phase === 'FLIP_CHOICE') {
          // From here on the cards are secret
          setLocalActivePlayer(getActingPlayer(nextState) ?? 0);
          setHotseatLocked(true);
        } else if (activeMatch.mode === 'local') {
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
    (mode: 'cpu' | 'local', scoreLimit: number, teamIds: [string, string], bestOf: BestOf = 1) => {
      cleanupTransport();
      // Against the computer the call is always yours
      const initial = createInitialGameState({ scoreLimit, startWithSapuc: isTryingSapuc(), flipCaller: mode === 'cpu' ? 0 : undefined });
      const newMatch: ActiveMatch = {
        mode,
        role: 'solo',
        localPlayer: 0,
        config: withFormat({ scoreLimit, teamIds }, bestOf),
      };
      matchRef.current = newMatch;
      setMatch(newMatch);
      commitHostState(initial);
      setGuestView(null);
      const firstActor = getActingPlayer(initial) ?? 0;
      setLocalActivePlayer(firstActor);
      // The disc flip has no secrets
      setHotseatLocked(false);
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
          matchRef.current
            ? {
                type: 'LOBBY_INFO',
                config: matchRef.current.config,
                started: startedRef.current,
              }
            : null,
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
              // Coming back to a match: same teams as before
              teamIds: startedRef.current
                ? currentMatch.config.teamIds
                : [currentMatch.config.teamIds[0], msg.teamId || DEFAULT_TEAM_P2.id],
            };
            setOpponentLeft(false);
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
          } else if (msg.type === 'LEAVE') {
            setOpponentLeft(true);
            setConnError(leftMessage());
          } else if (msg.type === 'REQUEST_REMATCH') {
            const currentMatch = matchRef.current;
            if (!currentMatch) return;
            const config = configForNextGame(currentMatch.config);
            const next: ActiveMatch = { ...currentMatch, config };
            matchRef.current = next;
            setMatch(next);
            const fresh = createInitialGameState({ scoreLimit: config.scoreLimit });
            commitHostState(fresh);
            syncToGuest(fresh, config, true);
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
    (scoreLimit: number, hostTeamId: string, bestOf: BestOf = 1) =>
      openHostedRoom({
        code: generateRoomCode(),
        token: newId(),
        config: withFormat(
          {
            scoreLimit,
            teamIds: [hostTeamId || DEFAULT_TEAM_P1.id, DEFAULT_TEAM_P2.id],
          },
          bestOf,
        ),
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
            setJoinBlocked(false);
            setCanRejoin(msg.started === true);
            const teamId = guestTeamRef.current;
            if (teamId && teamId === msg.config.teamIds[0] && !startedRef.current && !msg.started) {
              guestTeamRef.current = null;
              setGuestReady(false);
            } else if (teamId) {
              transport.send({ type: 'JOIN', teamId });
            }
            setMatch((current) => current && { ...current, config: msg.config });
          } else if (msg.type === 'ROOM_FULL') {
            // It may be our own old connection: the host notices in a few seconds
            setJoinBlocked('full');
            transport.close();
            setConnStatus('error');
            setConnError(
              tr(
                'In questa stanza si sta già giocando. Se eri tu, resta qui: ti ricollego da solo.',
                'A match is already being played in this room. If it was you, stay here: you’ll be back in a moment.',
              ),
            );
          } else if (msg.type === 'REPLACED' || msg.type === 'LEAVE') {
            setJoinBlocked('closed');
            setOpponentLeft(msg.type === 'LEAVE');
            if (msg.type === 'LEAVE') saveSeat(null);
            transport.close();
            setConnStatus('error');
            setConnError(
              msg.type === 'LEAVE'
                ? leftMessage()
                : tr('La partita continua in un’altra scheda.', 'The match goes on in another tab.'),
            );
          } else if (msg.type === 'ERROR') {
            setConnError(msg.message);
          }
        },
      });

      // Page reloaded or link opened again during the match: straight back to the table, same team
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
          scoreLimit: 3,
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
    if (!isGuest || joinBlocked === 'closed' || (connStatus !== 'error' && connStatus !== 'disconnected')) return;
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

  // No reason to wait for the next attempt when the player or the network comes back
  useEffect(() => {
    if (!isGuest || joinBlocked === 'closed') return;
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      // An attempt started without network would only time out: begin a new one
      if (transportRef.current?.status !== 'connected') reconnect();
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('online', onBack);
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('online', onBack);
    };
  }, [isGuest, joinBlocked, reconnect]);

  // A finished match is not one to go back to
  const guestPhase = guestView?.phase;
  useEffect(() => {
    if (!isGuest || !roomCode || !guestPhase) return;
    const teamId = guestTeamRef.current;
    if (guestPhase === 'GAME_OVER') saveSeat(null);
    else if (teamId) saveSeat({ code: roomCode, teamId });
  }, [isGuest, roomCode, guestPhase]);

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
      const config = configForNextGame(activeMatch.config);
      const next: ActiveMatch = { ...activeMatch, config };
      matchRef.current = next;
      setMatch(next);
      const fresh = createInitialGameState({ scoreLimit: config.scoreLimit });
      commitHostState(fresh);
      syncToGuest(fresh, config, true);
      return;
    }

    const config = configForNextGame(activeMatch.config);
    const next: ActiveMatch = { ...activeMatch, config };
    matchRef.current = next;
    setMatch(next);
    const fresh = createInitialGameState({
      scoreLimit: config.scoreLimit,
      startWithSapuc: isTryingSapuc(),
      flipCaller: activeMatch.mode === 'cpu' ? 0 : undefined,
    });
    commitHostState(fresh);
    const firstActor = getActingPlayer(fresh) ?? 0;
    setLocalActivePlayer(firstActor);
    setHotseatLocked(false);
  }, [commitHostState, syncToGuest]);

  const leaveMatch = useCallback(() => {
    if (matchRef.current?.mode === 'online' && matchRef.current.role === 'host') clearHostedRoom();
    saveSeat(null);
    transportRef.current?.leave();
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
    joinBlocked: joinBlocked !== false,
    canRejoin,
    opponentLeft,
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
