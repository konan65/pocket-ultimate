import type { TeamConfig } from './types';

/** The Festa family: its players are drawn in src/art/casts.ts */
export const festaFamilyTeam: TeamConfig = {
  id: 'festa-family',
  name: 'Festa Family',
  shortName: 'FESTA',
  city: 'Rimini',
  association: 'Famiglia Festa',
  divisions: [
    'Mixed'
  ],
  tagline: 'Gianluca, Sara, Giacomo, Chiara e Francesco: in campo c’è tutta la famiglia',
  colors: {
    primary: '#1787d8',
    secondary: '#1b3566',
    accent: '#ffd23f',
    discBg: '#eff8ff',
    discText: '#1b3566'
  },
  logo: './teams/festa-family/logo.png',
};
