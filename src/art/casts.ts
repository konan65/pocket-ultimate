/**
 * Teams with drawings of their own on the cards: their players, or the generic players in the
 * team's real kit. Everyone else gets the generic players in team colours. Nothing here is
 * shared with other teams, LSDF Mix included.
 */
import type { CardTypeId } from '../engine/types';
import festaUrl from './festaFamily.webp';
import festaEntries from './festaFamily.json';
import gremlinsUrl from './gremlins.webp';
import gremlinsEntries from './gremlins.json';
import type { Kit } from './paint';

/** Five tones each, from shadow to light */
export interface PersonColours { skin: string; hair: string; eyes: string; cap: string }
export interface Cast {
  url: string;
  entries: unknown;
  /** Left out when the players are the generic ones */
  who?: {
    people: Record<string, PersonColours & { name: string }>;
    cards: Record<CardTypeId, string>;
  };
}

/** The purple and gold kit with a grin on the chest. `grin`: also worn when they score. */
const GREMLINS_KIT: Kit = { main: '#7a2296', shorts: '#5a1a74', accent: '#e6b64c', grin: true };
const KITS: Record<string, Kit> = { gremlins: GREMLINS_KIT, 'festa-family': GREMLINS_KIT };
/** Real kit of a team, when it is not just its colours */
export const getKit = (teamId: string): Kit | undefined => KITS[teamId];

const CASTS: Record<string, Cast> = {
  gremlins: { url: gremlinsUrl, entries: gremlinsEntries },
  'festa-family': {
    url: festaUrl,
    entries: festaEntries,
    who: { people: {
      gianluca: { name: 'Gianluca', skin: '74402c ad6e4c d79a73 f3c5a0 fee3cb', hair: '2a1d16 4a362a 6f5441 957560 bd9f88', eyes: '#2f7fa8', cap: '#1c3a78' },
      sara: { name: 'Sara', skin: '7a4a30 b0764c d59d6c f0c79b fde2c6', hair: '120c0c 251a18 3c2b27 5a433b 7f6458', eyes: '#4a2c18', cap: '#1c3a78' },
      giacomo: { name: 'Giacomo', skin: '6f422a a66d46 cd9565 ebbf92 fbdcba', hair: '23120b 42231a 6b3b26 96593a c08056', eyes: '#5a3a1e', cap: '#1c3a78' },
      chiara: { name: 'Chiara', skin: '7b4a35 b47a58 dca27c f5cba8 fee6d0', hair: '4a3118 7a5529 a97c42 d0a663 edcf94', eyes: '#4c6b52', cap: '#1c3a78' },
      francesco: { name: 'Francesco', skin: '6a3d22 9c6238 c58a55 e8ba86 f9dab4', hair: '2e1c10 54361e 82572f ad7b46 d4a56c', eyes: '#4a2c18', cap: '#1c3a78' },
    },
    cards: {
      backhand: 'francesco', break_backhand: 'francesco', blade_d: 'francesco', travel: 'francesco',
      scoober: 'sara', break_forehand: 'sara', backhand_d: 'sara', lockdown_forehand_d: 'sara',
      forehand: 'chiara', break_huck: 'chiara', scoober_d: 'chiara', break_backhand_d: 'chiara', reset: 'chiara',
      blade: 'giacomo', huck: 'giacomo', hammer_d: 'giacomo', break_forehand_d: 'giacomo', layout_d: 'giacomo',
      hammer: 'gianluca', forehand_d: 'gianluca', lockdown_backhand_d: 'gianluca', stall_out: 'gianluca', sideline_trap: 'gianluca',
    } },
  },
};

export const getCast = (teamId: string): Cast | undefined => CASTS[teamId];
/** Name of who is drawn on a card, for teams with their own players */
export function drawnPlayerName(teamId: string, cardId: CardTypeId): string | undefined {
  const who = getCast(teamId)?.who;
  return who?.people[who.cards[cardId]].name;
}
