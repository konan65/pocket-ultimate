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

/** Without a code: the last room, whatever it was. */
export function loadHostedRoom(code?: string): HostedRoom | null {
  try {
    const room = JSON.parse(localStorage.getItem(KEY) ?? 'null') as HostedRoom | null;
    if (!room?.state || !room.config || !room.token || (code && room.code !== code)) return null;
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

/** Guest side: room and team, to sit down again after a reload or from a new tab. */
export interface Seat {
  code: string;
  teamId: string;
  savedAt: number;
}
const SEAT_KEY = 'pocket-ultimate-seat';

export function readSeat(): Seat | null {
  try {
    const seat = JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null') as Seat | null;
    return seat?.code && Date.now() - seat.savedAt < MAX_AGE_MS ? seat : null;
  } catch {
    return null;
  }
}

export function saveSeat(seat: Omit<Seat, 'savedAt'> | null): void {
  try {
    if (seat) localStorage.setItem(SEAT_KEY, JSON.stringify({ ...seat, savedAt: Date.now() }));
    else localStorage.removeItem(SEAT_KEY);
  } catch {
    // Storage blocked: after a reload the team is simply asked again
  }
}

/** Code of an online match left halfway in this browser, if any. */
export function getUnfinishedMatch(): string | null {
  const hosted = loadHostedRoom();
  if (hosted?.started && hosted.state.phase !== 'GAME_OVER') return hosted.code;
  return readSeat()?.code ?? null;
}
