import type { GameState } from '../engine/types';
import type { LobbyConfig } from './types';

/**
 * The room this browser is hosting. Phones often drop a page while its owner is sending the
 * invite: with this copy, reloading or opening the invite link gives the same room back.
 */
export interface HostedRoom {
  code: string;
  /** Lets the signaling server recognise the owner of the code */
  token: string;
  config: LobbyConfig;
  state: GameState;
  started: boolean;
  savedAt: number;
}

const KEY = 'pocket-ultimate-hosted-room';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function saveHostedRoom(room: Omit<HostedRoom, 'savedAt'>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...room, savedAt: Date.now() }));
  } catch {
    // Storage full or blocked: the room simply won't survive a reload
  }
}

export function loadHostedRoom(code: string): HostedRoom | null {
  try {
    const room = JSON.parse(localStorage.getItem(KEY) ?? 'null') as HostedRoom | null;
    if (!room?.state || !room.config || !room.token || room.code !== code) return null;
    return Date.now() - room.savedAt < MAX_AGE_MS ? room : null;
  } catch {
    return null;
  }
}

export function clearHostedRoom(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear
  }
}
