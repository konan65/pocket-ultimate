import type { CardTypeId } from '../engine/types';
import type {
  CardArtSpec,
  CardPhotoEntry,
  TeamColors,
  TeamConfig,
  TeamDivision,
} from './types';

export interface TeamsManifest {
  version: 1;
  updatedAt: string;
  teams: TeamConfig[];
}

const VALID_DIVISIONS = new Set<TeamDivision>(['Open', 'Women', 'Mixed']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asColorString(value: unknown, fallback: string): string {
  const s = asNonEmptyString(value);
  return s ?? fallback;
}

export function normalizeCardArtEntries(spec: CardArtSpec | undefined): CardPhotoEntry[] {
  if (!spec) return [];
  const list = Array.isArray(spec) ? spec : [spec];
  const entries: CardPhotoEntry[] = [];
  for (const item of list) {
    if (typeof item === 'string') {
      const src = item.trim();
      if (src) entries.push({ src });
    } else if (isRecord(item) && typeof item.src === 'string') {
      const src = item.src.trim();
      if (!src) continue;
      const playerName =
        typeof item.playerName === 'string' && item.playerName.trim()
          ? item.playerName.trim()
          : undefined;
      entries.push(playerName ? { src, playerName } : { src });
    }
  }
  return entries;
}

function sanitizeCardArt(
  raw: unknown,
): Partial<Record<CardTypeId, CardPhotoEntry[]>> | undefined {
  if (!isRecord(raw)) return undefined;
  const result: Partial<Record<CardTypeId, CardPhotoEntry[]>> = {};
  for (const [cardId, spec] of Object.entries(raw)) {
    const entries = normalizeCardArtEntries(spec as CardArtSpec | undefined);
    if (entries.length > 0) {
      result[cardId as CardTypeId] = entries;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function sanitizeColors(raw: unknown): TeamColors | null {
  if (!isRecord(raw)) return null;
  const primary = asNonEmptyString(raw.primary);
  const secondary = asNonEmptyString(raw.secondary);
  if (!primary || !secondary) return null;
  return {
    primary,
    secondary,
    accent: asColorString(raw.accent, '#fbbf24'),
    discBg: asColorString(raw.discBg, '#ffffff'),
    discText: asColorString(raw.discText, '#0f172a'),
  };
}

function sanitizeTeam(raw: unknown): TeamConfig | null {
  if (!isRecord(raw)) return null;
  const id = asNonEmptyString(raw.id);
  const name = asNonEmptyString(raw.name);
  const shortName = asNonEmptyString(raw.shortName);
  const colors = sanitizeColors(raw.colors);
  if (!id || !name || !shortName || !colors) return null;

  const divisionsRaw = Array.isArray(raw.divisions) ? raw.divisions : [];
  const divisions = divisionsRaw.filter(
    (d): d is TeamDivision => typeof d === 'string' && VALID_DIVISIONS.has(d as TeamDivision),
  );
  if (divisions.length === 0) {
    divisions.push('Open');
  }

  const team: TeamConfig = {
    id,
    name,
    shortName,
    city: asColorString(raw.city, 'Rimini'),
    association: asColorString(raw.association, 'Libera Società del Frisbee'),
    divisions,
    tagline: typeof raw.tagline === 'string' ? raw.tagline.trim() : '',
    colors,
  };

  const logo = asNonEmptyString(raw.logo);
  if (logo) team.logo = logo;

  const cardArt = sanitizeCardArt(raw.cardArt);
  if (cardArt) team.cardArt = cardArt;

  const cardBackOffense = asNonEmptyString(raw.cardBackOffense);
  if (cardBackOffense) team.cardBackOffense = cardBackOffense;

  const cardBackDefense = asNonEmptyString(raw.cardBackDefense);
  if (cardBackDefense) team.cardBackDefense = cardBackDefense;

  if (raw.isMixTeam === true) {
    team.isMixTeam = true;
    team.mixFromTeamIds = Array.isArray(raw.mixFromTeamIds)
      ? raw.mixFromTeamIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
  }

  return team;
}

export function parseTeamsManifest(raw: unknown): TeamConfig[] | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.teams) || raw.teams.length === 0) return null;

  const seenIds = new Set<string>();
  const teams: TeamConfig[] = [];
  for (const item of raw.teams) {
    const team = sanitizeTeam(item);
    if (!team || seenIds.has(team.id)) return null;
    seenIds.add(team.id);
    teams.push(team);
  }
  return teams.length > 0 ? teams : null;
}

export function buildManifestObject(teams: TeamConfig[]): TeamsManifest {
  const cleanedTeams = teams.map((team) => {
    const clean: TeamConfig = {
      id: team.id.trim(),
      name: team.name.trim(),
      shortName: team.shortName.trim(),
      city: team.city.trim(),
      association: team.association.trim(),
      divisions: [...team.divisions],
      tagline: team.tagline.trim(),
      colors: { ...team.colors },
    };

    if (team.logo?.trim()) clean.logo = team.logo.trim();
    if (team.cardBackOffense?.trim()) clean.cardBackOffense = team.cardBackOffense.trim();
    if (team.cardBackDefense?.trim()) clean.cardBackDefense = team.cardBackDefense.trim();

    if (team.cardArt) {
      const normalized = sanitizeCardArt(team.cardArt);
      if (normalized) clean.cardArt = normalized;
    }

    if (team.isMixTeam) {
      clean.isMixTeam = true;
      clean.mixFromTeamIds = [...(team.mixFromTeamIds ?? [])];
    }

    return clean;
  });

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    teams: cleanedTeams,
  };
}

export function serializeTeamsManifest(teams: TeamConfig[]): string {
  return `${JSON.stringify(buildManifestObject(teams), null, 2)}\n`;
}

function toRawCommitUrl(
  publicPath: string,
  owner: string,
  repo: string,
  commitSha: string,
): string {
  const trimmed = publicPath.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const normalized = trimmed.replace(/^\.?\//, '');
  if (!normalized.startsWith('teams/') || normalized.includes('..')) {
    return trimmed;
  }
  const encodedPath = `public/${normalized}`
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(commitSha)}/${encodedPath}`;
}

/**
 * Riscrive temporaneamente in memoria i percorsi `./teams/...` verso gli URL immutabili
 * `raw.githubusercontent.com/<owner>/<repo>/<commitSha>/public/teams/...` così le modifiche
 * salvate dall'Admin appaiono subito nel gioco anche prima del rebuild di GitHub Pages.
 */
export function resolveTeamsAtCommit(
  teams: TeamConfig[],
  owner: string,
  repo: string,
  commitSha: string,
): TeamConfig[] {
  if (!commitSha.trim()) return teams;
  return teams.map((team) => {
    const next: TeamConfig = {
      ...team,
      divisions: [...team.divisions],
      colors: { ...team.colors },
      ...(team.mixFromTeamIds ? { mixFromTeamIds: [...team.mixFromTeamIds] } : {}),
    };
    if (team.logo) {
      next.logo = toRawCommitUrl(team.logo, owner, repo, commitSha);
    }
    if (team.cardBackOffense) {
      next.cardBackOffense = toRawCommitUrl(team.cardBackOffense, owner, repo, commitSha);
    }
    if (team.cardBackDefense) {
      next.cardBackDefense = toRawCommitUrl(team.cardBackDefense, owner, repo, commitSha);
    }
    if (team.cardArt) {
      const resolvedArt: Partial<Record<CardTypeId, CardPhotoEntry[]>> = {};
      for (const [cardId, spec] of Object.entries(team.cardArt)) {
        const entries = normalizeCardArtEntries(spec as CardArtSpec | undefined).map((e) => ({
          ...e,
          src: toRawCommitUrl(e.src, owner, repo, commitSha),
        }));
        if (entries.length > 0) {
          resolvedArt[cardId as CardTypeId] = entries;
        }
      }
      if (Object.keys(resolvedArt).length > 0) {
        next.cardArt = resolvedArt;
      } else {
        delete next.cardArt;
      }
    }
    return next;
  });
}
