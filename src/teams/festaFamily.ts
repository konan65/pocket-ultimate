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
    primary: '#7a2296',
    secondary: '#5a1a74',
    accent: '#e6b64c',
    discBg: '#fbf3ff',
    discText: '#5a1a74'
  },
  logo: './teams/festa-family/logo.png',
};
