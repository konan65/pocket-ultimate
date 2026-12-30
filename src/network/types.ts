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
}

export type HostToGuestMessage =
  | { type: 'LOBBY_INFO'; config: LobbyConfig }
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

export type NetworkMessage = HostToGuestMessage | GuestToHostMessage;

export interface GameTransport {
  readonly status: ConnectionStatus;
  readonly roomCode: string | null;
  readonly error: string | null;
  send(message: NetworkMessage): void;
  close(): void;
}
