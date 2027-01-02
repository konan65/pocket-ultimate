import type { PlayerAction, PublicPlayerView } from '../engine/types';

export type GameMode = 'online' | 'cpu' | 'local';

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'waiting_guest'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface LobbyConfig {
  scoreLimit: number;
  teamIds: [string, string];
  /** 3 = al meglio delle 3 partite; assente o 1 = partita singola */
  bestOf?: 1 | 3;
  /** Partite vinte finora da ciascuno, solo nelle serie */
  series?: { wins: [number, number] };
}

export type HostToGuestMessage =
  /** `started`: a match is waiting for its guest, who only has to sit down again */
  | { type: 'LOBBY_INFO'; config: LobbyConfig; started?: boolean }
  | { type: 'SYNC_STATE'; view: PublicPlayerView; config: LobbyConfig }
  | { type: 'REMATCH'; view: PublicPlayerView; config: LobbyConfig }
  /** Someone else is already playing in this room */
  | { type: 'ROOM_FULL' }
  /** The same guest came in from another tab */
  | { type: 'REPLACED' }
  | { type: 'ERROR'; message: string };

export type GuestToHostMessage =
  | { type: 'JOIN'; teamId: string }
  | { type: 'ACTION'; action: PlayerAction }
  | { type: 'REQUEST_REMATCH' };

/** Both ways: "I'm still here", and "I'm leaving on purpose" */
export type LinkMessage = { type: 'PING' } | { type: 'LEAVE' };

export type NetworkMessage = HostToGuestMessage | GuestToHostMessage | LinkMessage;

export interface GameTransport {
  readonly status: ConnectionStatus;
  readonly roomCode: string | null;
  readonly error: string | null;
  send(message: NetworkMessage): void;
  close(): void;
}
