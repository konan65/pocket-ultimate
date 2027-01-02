import { buildManifestObject, parseTeamsManifest, type TeamConfig } from '../teams';
import { fetchSiteTeams, mergeTeams, readRemovedIds } from '../teams/published';
import { INBOX_API_URL } from './inboxApi';

export interface AdminTeams {
  version: number;
  teams: TeamConfig[];
  removedIds: string[];
}

async function call(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${INBOX_API_URL}${path}`, {
    cache: 'no-store',
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Errore del server (${res.status}).`);
  }
  return res;
}

export async function fetchAdminIdentity(token: string): Promise<string> {
  const res = await call(token, '/admin/session');
  return ((await res.json()) as { identity: string }).identity;
}

export async function fetchAdminTeams(token: string): Promise<AdminTeams> {
  const [res, site] = await Promise.all([call(token, '/teams'), fetchSiteTeams()]);
  const raw = (await res.json()) as { version: number };
  const removedIds = readRemovedIds(raw);
  // Vuoto finché nessuno ha salvato la prima volta
  const teams = mergeTeams(parseTeamsManifest(raw) ?? [], site ?? [], removedIds);
  if (teams.length === 0) throw new Error('Impossibile leggere le squadre.');
  return { version: raw.version, removedIds, teams };
}

export async function saveAdminTeams(
  token: string,
  data: { version: number; teams: TeamConfig[]; removedIds: string[] },
): Promise<void> {
  await call(token, '/admin/teams', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      teams: buildManifestObject(data.teams).teams,
      version: data.version,
      removedIds: data.removedIds,
    }),
  });
}

export async function uploadAdminImage(token: string, base64: string): Promise<string> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const res = await call(token, '/admin/images', { method: 'POST', body: bytes });
  return ((await res.json()) as { src: string }).src;
}

/** Pubblica una foto arrivata dal link di invito così come è stata inviata. */
export async function approveSubmission(token: string, id: string): Promise<string> {
  const res = await call(token, `/admin/submissions/${encodeURIComponent(id)}/approve`, { method: 'POST' });
  return ((await res.json()) as { src: string }).src;
}
