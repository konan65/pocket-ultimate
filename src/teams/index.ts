import { bronxInLoveTeam } from './bronxInLove';
import { cotaKingTeam } from './cotaKing';
import { cotaricaGrandesTeam } from './cotaricaGrandes';
import { cotequilaTeam } from './cotequila';
import { festaFamilyTeam } from './festaFamily';
import { gremlinsTeam } from './gremlins';
import { lsdfMixTeam } from './lsdfMix';
import { tequilaBoomBoomTeam } from './tequilaBoomBoom';
import { tequilaBoomLadyTeam } from './tequilaBoomLady';
import type { TeamConfig } from './types';

/**
 * Le 7 squadre ufficiali della Libera Società del Frisbee (LSDF).
 */
export const LSDF_TEAMS: TeamConfig[] = [
  cotaricaGrandesTeam,
  gremlinsTeam,
  tequilaBoomBoomTeam,
  tequilaBoomLadyTeam,
  cotaKingTeam,
  cotequilaTeam,
  bronxInLoveTeam,
];

/**
 * Registro completo selezionabile nella webapp:
 * le 7 squadre LSDF + la squadra speciale LSDF Mix che pesca le foto dalle altre.
 */
export const TEAMS: TeamConfig[] = [...LSDF_TEAMS, festaFamilyTeam, lsdfMixTeam];

export const DEFAULT_TEAM_P1 = cotaricaGrandesTeam;
export const DEFAULT_TEAM_P2 = tequilaBoomBoomTeam;

const LEGACY_TEAM_ALIASES: Record<string, string> = {
  cotarica: 'cotarica-grandes',
  'paganello-stars': 'tequila-boom-boom',
};

export function resolveTeamFromList(id: string, list: TeamConfig[]): TeamConfig {
  const resolvedId = LEGACY_TEAM_ALIASES[id] ?? id;
  return list.find((team) => team.id === resolvedId) ?? list[0] ?? TEAMS[0];
}

export function getTeamById(id: string): TeamConfig {
  return resolveTeamFromList(id, TEAMS);
}

export type { TeamConfig, TeamColors, TeamDivision, CardPhotoEntry, CardArtSpec } from './types';
export { resolveCardArt, countTeamCustomCards } from './resolver';
export type { ResolvedCardArt } from './resolver';
export {
  buildManifestObject,
  normalizeCardArtEntries,
  parseTeamsManifest,
  resolveTeamsAtCommit,
  serializeTeamsManifest,
} from './manifest';
export type { TeamsManifest } from './manifest';
export { deriveTeamColors } from './colors';
export { isComingSoon } from './comingSoon';
export { TeamsProvider, useTeams } from './TeamsContext';
