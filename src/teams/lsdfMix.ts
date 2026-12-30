import type { TeamConfig } from './types';

export const lsdfMixTeam: TeamConfig = {
  id: 'lsdf-mix',
  name: 'LSDF Mix',
  shortName: 'LSDF',
  city: 'Rimini',
  association: 'Libera Società del Frisbee',
  divisions: ['Open', 'Women', 'Mixed'],
  tagline: 'Selezione All-Star LSDF: pesca le foto da tutte le squadre dell’ASD',
  colors: {
    primary: '#0891b2',
    secondary: '#0f172a',
    accent: '#fbbf24',
    discBg: '#ecfeff',
    discText: '#155e75',
  },
  isMixTeam: true,
  mixFromTeamIds: [
    'cotarica-grandes',
    'gremlins',
    'tequila-boom-boom',
    'tequila-boom-lady',
    'cota-king',
    'cotequila',
    'bronx-in-love',
  ],
  // logo: './teams/lsdf-mix/logo.png',
};
