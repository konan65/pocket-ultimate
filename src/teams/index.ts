import { cotaricaTeam } from './cotarica';
import { paganelloStarsTeam } from './paganelloStars';
import type { TeamConfig } from './types';

/**
 * Registro ufficiale delle squadre selezionabili nella webapp.
 * Per aggiungere una nuova squadra:
 * 1. Crea un file `src/teams/nomeSquadra.ts` copiando `_template.ts.example`
 * 2. Metti le eventuali foto in `public/teams/<team-id>/`
 * 3. Importa e aggiungi la squadra all'array `TEAMS` qui sotto.
 */
export const TEAMS: TeamConfig[] = [cotaricaTeam, paganelloStarsTeam];

export const DEFAULT_TEAM_P1 = cotaricaTeam;
export const DEFAULT_TEAM_P2 = paganelloStarsTeam;

export function getTeamById(id: string): TeamConfig {
  return TEAMS.find((team) => team.id === id) ?? TEAMS[0];
}

export type { TeamConfig, TeamColors } from './types';
