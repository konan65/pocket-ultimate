import { startsOnTabletop } from '../table/look';

/** Links that open a chat app with the invite already written: only the friend is left to pick. */
export function getInviteLinks(message: string, url: string): { whatsapp: string; telegram: string } {
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`,
  };
}

export function getInviteUrl(roomCode: string): string {
  // Invited from the trial table: the friend sees the same one
  const look = startsOnTabletop() ? '&grafica=tavolo' : '';
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}${look}`;
}

export function getRoomFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get('room');
}

/** Keeps the room in the address bar, so that a reload comes back to it. */
export function setRoomInUrl(roomCode: string | null): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get('room') === roomCode) return;
  if (roomCode) url.searchParams.set('room', roomCode);
  else url.searchParams.delete('room');
  window.history.replaceState(null, '', url);
}
