import { tr } from '../i18n';
import type { TeamConfig } from '../teams';

const DEFAULT_INBOX_API_URL = 'https://pocket-ultimate-inbox.ivan-notar.workers.dev';

export const INBOX_API_URL = (
  (import.meta.env.VITE_INBOX_API_URL as string | undefined)?.trim() ||
  DEFAULT_INBOX_API_URL
).replace(/\/+$/, '');

export interface InboxSubmission {
  id: string;
  teamName: string;
  playerName: string;
  suggestedCard: string;
  note: string;
  createdAt: string;
}

export interface AdminInboxResponse {
  inviteCode: string;
  submissions: InboxSubmission[];
}

export interface SubmitPhotoPayload {
  inviteKey: string;
  teamName: string;
  playerName?: string;
  suggestedCard?: string;
  note?: string;
  imageBase64: string;
}

export function isInboxConfigured(baseUrl: string = INBOX_API_URL): boolean {
  return baseUrl.trim().length > 0;
}

export function extractInviteKeyFromLocation(hash: string, search: string): string {
  const hashQueryIdx = hash.indexOf('?');
  if (hashQueryIdx >= 0) {
    const hashParams = new URLSearchParams(hash.slice(hashQueryIdx + 1));
    const fromHash = hashParams.get('k')?.trim();
    if (fromHash) return fromHash;
  }
  const searchParams = new URLSearchParams(search);
  return searchParams.get('k')?.trim() ?? '';
}

export function buildPlayerInviteUrl(
  inviteCode: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : '',
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/',
): string {
  const normalizedPath = pathname || '/';
  return `${origin}${normalizedPath}#/invia-foto?k=${encodeURIComponent(inviteCode.trim())}`;
}

function normalizeTeamLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Prova ad abbinare la squadra scritta liberamente dal giocatore con una squadra esistente
 * (escludendo sempre la squadra speciale Mix). Ritorna `null` se non c'è una corrispondenza chiara.
 */
export function findBestMatchingTeamId(
  writtenTeamName: string,
  teams: TeamConfig[],
): string | null {
  const query = normalizeTeamLabel(writtenTeamName);
  if (!query) return null;

  const candidates = teams.filter((t) => !t.isMixTeam);

  // 1. Match esatto su name, shortName o id
  for (const team of candidates) {
    const nameNorm = normalizeTeamLabel(team.name);
    const shortNorm = normalizeTeamLabel(team.shortName);
    const idNorm = normalizeTeamLabel(team.id);
    if (query === nameNorm || query === shortNorm || query === idNorm) {
      return team.id;
    }
  }

  // 2. Match parziale univoco (solo se >= 4 caratteri per evitare falsi positivi)
  if (query.length >= 4) {
    const partials = candidates.filter((team) => {
      const nameNorm = normalizeTeamLabel(team.name);
      return nameNorm.includes(query) || query.includes(nameNorm);
    });
    if (partials.length === 1) {
      return partials[0].id;
    }
  }

  return null;
}

async function parseJsonError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (typeof body?.error === 'string' && body.error.trim()) {
      return body.error;
    }
  } catch {
    // ignore
  }
  return fallback;
}

export async function submitPlayerPhoto(
  payload: SubmitPhotoPayload,
  baseUrl: string = INBOX_API_URL,
): Promise<{ id: string; createdAt: string }> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  if (!cleanUrl) {
    throw new Error(tr('Servizio invio foto non ancora attivato.', 'The photo service isn’t active yet.'));
  }

  const res = await fetch(`${cleanUrl}/submissions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Invite-Key': payload.inviteKey.trim(),
    },
    body: JSON.stringify({
      teamName: payload.teamName.trim(),
      playerName: payload.playerName?.trim() ?? '',
      suggestedCard: payload.suggestedCard?.trim() ?? '',
      note: payload.note?.trim() ?? '',
      imageBase64: payload.imageBase64,
    }),
  });

  if (!res.ok) {
    throw new Error(await parseJsonError(res, tr(`Errore invio foto (${res.status}).`, `Error sending the photo (${res.status}).`)));
  }

  return (await res.json()) as { id: string; createdAt: string };
}

function adminHeaders(githubToken: string, hasBody = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${githubToken.trim()}`,
  };
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

export async function fetchAdminInbox(
  githubToken: string,
  baseUrl: string = INBOX_API_URL,
): Promise<AdminInboxResponse> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/admin/submissions`, {
    headers: adminHeaders(githubToken),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, `Errore lettura coda foto (${res.status}).`));
  }
  return (await res.json()) as AdminInboxResponse;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function fetchInboxImageAsDataUrl(
  githubToken: string,
  id: string,
  baseUrl: string = INBOX_API_URL,
): Promise<{ dataUrl: string; base64: string; sizeBytes: number }> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/admin/submissions/${encodeURIComponent(id)}/image`, {
    headers: adminHeaders(githubToken),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, `Errore caricamento anteprima (${res.status}).`));
  }
  const buffer = await res.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  return {
    dataUrl: `data:image/jpeg;base64,${base64}`,
    base64,
    sizeBytes: buffer.byteLength,
  };
}

export async function deleteInboxSubmission(
  githubToken: string,
  id: string,
  baseUrl: string = INBOX_API_URL,
): Promise<void> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/admin/submissions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(githubToken),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, `Errore eliminazione foto (${res.status}).`));
  }
}

export async function deleteInboxSubmissionsBatch(
  githubToken: string,
  ids: string[],
  baseUrl: string = INBOX_API_URL,
): Promise<void> {
  if (ids.length === 0) return;
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/admin/submissions/delete-batch`, {
    method: 'POST',
    headers: adminHeaders(githubToken, true),
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, `Errore pulizia coda foto (${res.status}).`));
  }
}

export async function rotateInboxInviteCode(
  githubToken: string,
  baseUrl: string = INBOX_API_URL,
): Promise<{ inviteCode: string }> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/admin/invite/rotate`, {
    method: 'POST',
    headers: adminHeaders(githubToken),
  });
  if (!res.ok) {
    throw new Error(await parseJsonError(res, `Errore rigenerazione link invito (${res.status}).`));
  }
  return (await res.json()) as { inviteCode: string };
}
