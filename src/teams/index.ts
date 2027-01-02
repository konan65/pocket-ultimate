export {
  DEFAULT_TEAM_P1,
  DEFAULT_TEAM_P2,
  LSDF_TEAMS,
  TEAMS,
  getTeamById,
  resolveTeamFromList,
} from './registry';
export type { TeamConfig, TeamColors, TeamDivision, CardPhotoEntry, CardArtSpec } from './types';
export { resolveCardArt, countTeamCustomCards } from './resolver';
export type { ResolvedCardArt } from './resolver';
export {
  buildManifestObject,
  mapTeamImages,
  normalizeCardArtEntries,
  parseTeamsManifest,
} from './manifest';
export type { TeamsManifest } from './manifest';
export { deriveTeamColors } from './colors';
export { isComingSoon } from './comingSoon';
export { TeamsProvider, useTeams } from './TeamsContext';
