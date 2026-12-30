import type { CardTypeId } from '../engine/types';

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
  tagline: string;
  colors: TeamColors;
  /** Optional custom team logo path (e.g. './teams/cotarica/logo.png') */
  logo?: string;
  /**
   * Optional per-card custom images (e.g. { huck: './teams/cotarica/cards/huck.jpg' }).
   * Any card not listed automatically falls back to the built-in themed SVG illustration.
   */
  cardArt?: Partial<Record<CardTypeId, string>>;
  cardBackOffense?: string;
  cardBackDefense?: string;
}
