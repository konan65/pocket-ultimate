import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus, GameTransport, NetworkMessage } from './types';

const ROOM_PREFIX = 'pocket-ultimate-room-';

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PU-${out}`;
}

export function normalizeRoomCode(input: string): string {
  const clean = input.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return '';
  return clean.startsWith('PU-') ? clean : `PU-${clean}`;
}

function toPeerId(roomCode: string): string {
  return `${ROOM_PREFIX}${roomCode.toLowerCase()}`;
}

export interface PeerTransportCallbacks {
  onStatusChange: (status: ConnectionStatus, error?: string | null) => void;
  onMessage: (message: NetworkMessage) => void;
}

export class PeerGameTransport implements GameTransport {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private _status: ConnectionStatus = 'idle';
  private _roomCode: string | null = null;
  private _error: string | null = null;
  private callbacks: PeerTransportCallbacks;

  constructor(callbacks: PeerTransportCallbacks) {
    this.callbacks = callbacks;
  }

  get status(): ConnectionStatus {
    return this._status;
  }

  get roomCode(): string | null {
    return this._roomCode;
  }

  get error(): string | null {
    return this._error;
  }

  private setStatus(status: ConnectionStatus, error: string | null = null): void {
    this._status = status;
    this._error = error;
    this.callbacks.onStatusChange(status, error);
  }

  hostRoom(requestedCode?: string): string {
    this.close();
    const code = requestedCode ? normalizeRoomCode(requestedCode) : generateRoomCode();
    this._roomCode = code;
    this.setStatus('connecting');

    const peer = new Peer(toPeerId(code));
    this.peer = peer;

    peer.on('open', () => {
      this.setStatus('waiting_guest');
    });

    peer.on('connection', (conn) => {
      // Only accept one opponent in the room
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      this.setStatus('error', `Errore WebRTC host: ${err.message}`);
    });

    return code;
  }

  joinRoom(rawCode: string): void {
    this.close();
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.setStatus('error', 'Inserisci un codice stanza valido.');
      return;
    }

    this._roomCode = code;
    this.setStatus('connecting');

    const peer = new Peer();
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(toPeerId(code), { reliable: true });
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      this.setStatus('error', `Impossibile connettersi alla stanza ${code}: ${err.message}`);
    });
  }

  private attachConnection(conn: DataConnection): void {
    this.conn = conn;

    conn.on('open', () => {
      this.setStatus('connected');
    });

    conn.on('data', (data) => {
      if (data && typeof data === 'object' && 'type' in data) {
        this.callbacks.onMessage(data as NetworkMessage);
      }
    });

    conn.on('close', () => {
      this.setStatus('disconnected', 'L’avversario si è disconnesso.');
    });

    conn.on('error', (err) => {
      this.setStatus('error', `Errore connessione: ${err.message}`);
    });
  }

  send(message: NetworkMessage): void {
    if (this.conn && this.conn.open) {
      this.conn.send(message);
    }
  }

  close(): void {
    if (this.conn) {
      this.conn.close();
      this.conn = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this._status = 'idle';
    this._error = null;
  }
}
