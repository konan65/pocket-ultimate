import type { TeamConfig } from './types';

export const cotaricaGrandesTeam: TeamConfig = {
  id: 'cotarica-grandes',
  name: 'Cotarica Grandes',
  shortName: 'COTA',
  city: 'Rimini',
  association: 'Libera Società del Frisbee',
  divisions: ['Open'],
  tagline: 'Storica prima squadra Open di Rimini · Casa di Pocket Ultimate',
  colors: {
    primary: '#dc2626',
    secondary: '#1e293b',
    accent: '#fbbf24',
    discBg: '#fef08a',
    discText: '#991b1b',
  },
  // Quando caricherai le foto in public/teams/cotarica-grandes/, decommenta e compila:
  // logo: './teams/cotarica-grandes/logo.png',
  // cardArt: {
  //   backhand: ['./teams/cotarica-grandes/cards/backhand-1.jpg', './teams/cotarica-grandes/cards/backhand-2.jpg'],
  //   huck: './teams/cotarica-grandes/cards/huck.jpg',
  // },
};
