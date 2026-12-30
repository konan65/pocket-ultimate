import { tr } from '../i18n';
import Peer, { type DataConnection } from 'peerjs';
import type { ConnectionStatus, GameTransport, NetworkMessage } from './types';

const ROOM_PREFIX = 'pocket-ultimate-room-';

const CONNECT_TIMEOUT_MS = 15_000;
const SIGNALING_RETRY_MS = 3_000;
const GUEST_ID_KEY = 'pocket-ultimate-guest-id';

/** Errors of the signaling server only: an already open match can go on without it. */
const SIGNALING_ERRORS = new Set(['network', 'server-error', 'socket-error', 'socket-closed']);

/** Stable id for this browser, so the host recognises the same guest coming back. */
function getGuestId(): string {
  const fresh = Math.random().toString(36).slice(2) + Date.now().toString(36);
  try {
    const stored = localStorage.getItem(GUEST_ID_KEY);
    if (stored) return stored;
    localStorage.setItem(GUEST_ID_KEY, fresh);
  } catch {
    // Storage blocked: the id simply lasts for this connection
  }
  return fresh;
}

function describePeerError(err: { type?: string; message: string }, code: string): string {
  switch (err.type) {
    case 'peer-unavailable':
      return tr(`La stanza ${code} non esiste o l’avversario non è collegato.`, `Room ${code} doesn’t exist or your opponent isn’t connected.`);
    case 'unavailable-id':
      return tr('Codice stanza già in uso: crea una nuova stanza.', 'Room code already in use: create a new room.');
    case 'browser-incompatible':
      return tr('Questo browser non supporta il gioco online.', 'This browser doesn’t support online play.');
    default:
      return SIGNALING_ERRORS.has(err.type ?? '')
        ? tr('Server di collegamento non raggiungibile. Controlla la connessione e riprova.', 'Can’t reach the matchmaking server. Check your connection and try again.')
        : tr(`Errore di connessione: ${err.message}`, `Connection error: ${err.message}`);
  }
}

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
  /** Host only: guests in the room that are still picking their team */
  onGuestsWaiting?: (count: number) => void;
  /** Host only: what a guest should know before joining */
  getLobbyInfo?: () => NetworkMessage | null;
}

export class PeerGameTransport implements GameTransport {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private _status: ConnectionStatus = 'idle';
  private _roomCode: string | null = null;
  private _error: string | null = null;
  private callbacks: PeerTransportCallbacks;
  private guestId: string | null = null;
  private waitingGuests = new Set<DataConnection>();
  private connectTimer: number | undefined;
  private retryTimer: number | undefined;

  constructor(callbacks: PeerTransportCallbacks) {
    this.callbacks = callbacks;
  }

  /** Back from the chat app where the invite was sent: phones drop the room meanwhile. */
  private onVisible = () => {
    const { peer } = this;
    if (document.visibilityState === 'visible' && peer?.disconnected && !peer.destroyed) {
      window.clearTimeout(this.retryTimer);
      peer.reconnect();
    }
  };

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

  /** The token proves that a code used before is ours, e.g. after reloading the page. */
  hostRoom(requestedCode?: string, token?: string): string {
    this.close();
    const code = requestedCode ? normalizeRoomCode(requestedCode) : generateRoomCode();
    this._roomCode = code;
    this.setStatus('connecting');

    const peer = token ? new Peer(toPeerId(code), { token }) : new Peer(toPeerId(code));
    this.peer = peer;

    document.addEventListener('visibilitychange', this.onVisible);

    let opened = false;
    peer.on('open', () => {
      // Also fires after a signaling reconnect: don't disturb a running match
      if (!opened) this.setStatus('waiting_guest');
      opened = true;
    });

    peer.on('connection', (conn) => this.receiveGuest(conn));

    peer.on('error', (err) => {
      if (this.conn?.open || (opened && SIGNALING_ERRORS.has(err.type))) return;
      this.setStatus('error', describePeerError(err, code));
    });

    // Keep the room reachable, so that a dropped guest can find it again
    peer.on('disconnected', () => {
      if (!opened) return;
      window.clearTimeout(this.retryTimer);
      this.retryTimer = window.setTimeout(() => {
        if (this.peer === peer && peer.disconnected && !peer.destroyed) peer.reconnect();
      }, SIGNALING_RETRY_MS);
    });

    return code;
  }

  /** Guests wait here while they pick a team: the first one who joins gets the seat. */
  private receiveGuest(conn: DataConnection): void {
    const guestId = (conn.metadata as { guestId?: string } | undefined)?.guestId ?? null;
    const isTaken = () =>
      this.conn !== conn && !!this.conn?.open && (guestId === null || guestId !== this.guestId);
    const turnAway = (type: 'ROOM_FULL' | 'REPLACED', target: DataConnection) => {
      if (target.open) target.send({ type } satisfies NetworkMessage);
      // Leave the message the time to get there
      window.setTimeout(() => target.close(), 500);
    };
    const setWaiting = (waiting: boolean) => {
      if (waiting) this.waitingGuests.add(conn);
      else this.waitingGuests.delete(conn);
      this.callbacks.onGuestsWaiting?.(this.waitingGuests.size);
    };

    conn.on('open', () => {
      if (isTaken()) {
        turnAway('ROOM_FULL', conn);
        return;
      }
      setWaiting(true);
      const info = this.callbacks.getLobbyInfo?.();
      if (info) conn.send(info);
    });

    conn.on('data', (data) => {
      if (!data || typeof data !== 'object' || !('type' in data)) return;
      const message = data as NetworkMessage;
      if (this.conn !== conn) {
        if (message.type !== 'JOIN' || !this.waitingGuests.has(conn)) return;
        if (isTaken()) {
          setWaiting(false);
          turnAway('ROOM_FULL', conn);
          return;
        }
        const previous = this.conn;
        this.conn = conn;
        this.guestId = guestId;
        setWaiting(false);
        if (previous) turnAway('REPLACED', previous);
        this.setStatus('connected');
      }
      this.callbacks.onMessage(message);
    });

    conn.on('close', () => {
      setWaiting(false);
      if (this.conn !== conn) return;
      this.setStatus('disconnected', tr('L’avversario si è disconnesso.', 'Your opponent disconnected.'));
    });
  }

  /** Tells the guests still choosing that something about the room has changed. */
  refreshLobbyInfo(): void {
    const info = this.callbacks.getLobbyInfo?.();
    if (!info) return;
    for (const conn of [...this.waitingGuests, this.conn]) if (conn?.open) conn.send(info);
  }

  joinRoom(rawCode: string): void {
    this.close();
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.setStatus('error', tr('Inserisci un codice stanza valido.', 'Enter a valid room code.'));
      return;
    }

    this._roomCode = code;
    this.setStatus('connecting');

    const peer = new Peer();
    this.peer = peer;

    this.connectTimer = window.setTimeout(() => {
      if (this.peer === peer && !this.conn?.open) {
        this.setStatus('error', tr(`Nessuna risposta dalla stanza ${code}. Riprova.`, `No answer from room ${code}. Try again.`));
      }
    }, CONNECT_TIMEOUT_MS);

    peer.on('open', () => {
      const conn = peer.connect(toPeerId(code), {
        reliable: true,
        metadata: { guestId: getGuestId() },
      });
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.conn?.open) return;
      window.clearTimeout(this.connectTimer);
      this.setStatus('error', describePeerError(err, code));
    });
  }

  private attachConnection(conn: DataConnection): void {
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn) return;
      window.clearTimeout(this.connectTimer);
      this.setStatus('connected');
    });

    conn.on('data', (data) => {
      if (this.conn !== conn) return;
      if (data && typeof data === 'object' && 'type' in data) {
        this.callbacks.onMessage(data as NetworkMessage);
      }
    });

    conn.on('close', () => {
      if (this.conn !== conn) return;
      this.setStatus('disconnected', tr('L’avversario si è disconnesso.', 'Your opponent disconnected.'));
    });

    conn.on('error', (err) => {
      if (this.conn !== conn) return;
      this.setStatus('error', tr(`Errore connessione: ${err.message}`, `Connection error: ${err.message}`));
    });
  }

  send(message: NetworkMessage): void {
    if (this.conn && this.conn.open) {
      this.conn.send(message);
    }
  }

  close(): void {
    window.clearTimeout(this.connectTimer);
    window.clearTimeout(this.retryTimer);
    document.removeEventListener('visibilitychange', this.onVisible);
    // Detach first: 'close' events of a connection we drop on purpose must be ignored
    const { conn, peer } = this;
    this.conn = null;
    this.peer = null;
    this.waitingGuests.clear();
    conn?.close();
    peer?.destroy();
    this._status = 'idle';
    this._error = null;
  }
}
