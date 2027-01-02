import { INBOX_API_URL } from '../admin/inboxApi';
import { parseTeamsManifest } from './manifest';
import type { TeamConfig } from './types';

/** Le squadre scritte nel progetto, pubblicate insieme al sito. */
export async function fetchSiteTeams(): Promise<TeamConfig[] | null> {
  const res = await fetch(`./teams/manifest.json?v=${Date.now()}`, { cache: 'no-store' });
  return res.ok ? parseTeamsManifest(await res.json()) : null;
}

/**
 * Quelle salvate dagli admin vincono; dal progetto arrivano solo le squadre che il database
 * non conosce ancora e che nessuno ha eliminato.
 */
export function mergeTeams(
  saved: TeamConfig[],
  site: TeamConfig[],
  removedIds: string[],
): TeamConfig[] {
  const known = new Set([...saved.map((t) => t.id), ...removedIds]);
  const all = [...saved, ...site.filter((t) => !known.has(t.id))];
  return [...all.filter((t) => !t.isMixTeam), ...all.filter((t) => t.isMixTeam)];
}

export function readRemovedIds(raw: unknown): string[] {
  const ids = (raw as { removedIds?: unknown } | null)?.removedIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

/** Le squadre salvate dagli admin, con le sole foto approvate. Null se non risponde o è vuoto. */
export async function fetchSavedTeams(
  baseUrl: string = INBOX_API_URL,
): Promise<{ teams: TeamConfig[]; removedIds: string[] } | null> {
  const res = await fetch(`${baseUrl}/teams`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const raw: unknown = await res.json();
  const teams = parseTeamsManifest(raw);
  return teams && { teams, removedIds: readRemovedIds(raw) };
}
