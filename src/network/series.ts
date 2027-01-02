import type { PlayerIndex } from '../engine/types';
import type { LobbyConfig } from './types';

/** Il punteggio massimo di una partita. */
export const SCORE_LIMIT = 3;
/** Partite da vincere per portarsi a casa una serie al meglio delle 3. */
export const SERIES_TO_WIN = 2;

export type BestOf = 1 | 3;

/** Configurazione di partenza: partita singola oppure serie al meglio delle 3. */
export function withFormat(config: LobbyConfig, bestOf: BestOf): LobbyConfig {
  return bestOf === 3
    ? { ...config, bestOf: 3, series: { wins: [0, 0] } }
    : { ...config, bestOf: 1, series: undefined };
}

export function isSeries(config: LobbyConfig): boolean {
  return config.bestOf === 3 && !!config.series;
}

/** Chi ha vinto la serie, o null se si gioca ancora (o se non c'è una serie). */
export function seriesWinner(config: LobbyConfig): PlayerIndex | null {
  const wins = config.series?.wins;
  if (!wins || config.bestOf !== 3) return null;
  if (wins[0] >= SERIES_TO_WIN) return 0;
  if (wins[1] >= SERIES_TO_WIN) return 1;
  return null;
}

/** Numero della partita in corso (1, 2 o 3). */
export function currentGame(config: LobbyConfig): number {
  const wins = config.series?.wins ?? [0, 0];
  return wins[0] + wins[1] + 1;
}

/** A fine partita: aggiunge la vittoria alla serie. */
export function recordGameWin(config: LobbyConfig, winner: PlayerIndex): LobbyConfig {
  if (!isSeries(config)) return config;
  const wins: [number, number] = [...config.series!.wins];
  wins[winner] += 1;
  return { ...config, series: { wins } };
}

/**
 * "Prossima partita" se la serie è aperta, "Rivincita" altrimenti (serie chiusa o partita singola):
 * una rivincita riparte da 0-0.
 */
export function configForNextGame(config: LobbyConfig): LobbyConfig {
  if (!isSeries(config) || seriesWinner(config) === null) return config;
  return { ...config, series: { wins: [0, 0] } };
}

/** Quello che il tavolo mostra di una serie. */
export interface SeriesInfo {
  game: number;
  wins: [number, number];
  /** Chi ha vinto la serie, null se è ancora aperta */
  winner: PlayerIndex | null;
}

export function seriesInfo(config: LobbyConfig): SeriesInfo | null {
  if (!isSeries(config)) return null;
  return { game: currentGame(config), wins: config.series!.wins, winner: seriesWinner(config) };
}
