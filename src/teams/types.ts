import type { CardTypeId } from '../engine/types';

export type TeamDivision = 'Open' | 'Women' | 'Mixed';

export interface TeamColors {
  /** Main jersey / header color (hex) */
  primary: string;
  /** Secondary / dark contrast color (hex) */
  secondary: string;
  /** Accent / highlight color (hex) */
  accent: string;
  /** Disc token background color (hex) */
  discBg: string;
  /** Disc token text / rim color (hex) */
  discText: string;
}

export interface TeamConfig {
  id: string;
  name: string;
  shortName: string;
  city: string;
  association: string;
  divisions: TeamDivision[];
  tagline: string;
  colors: TeamColors;
  /** Optional custom team logo path (e.g. './teams/cotarica-grandes/logo.png') */
  logo?: string;
  /**
   * Optional per-card custom photos: supports a single path or an array of paths
   * so multiple copies of the same throw can showcase different player shots.
   */
  cardArt?: Partial<Record<CardTypeId, string | string[]>>;
  cardBackOffense?: string;
  cardBackDefense?: string;
  /** True for the special LSDF Mix team that pulls photos across other teams */
  isMixTeam?: boolean;
  /** Source team IDs used when isMixTeam is true */
  mixFromTeamIds?: string[];
}
