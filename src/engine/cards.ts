import { text, tr, type Text } from '../i18n';
import type {
  CardInstance,
  CardTypeId,
  DefenseCardDef,
  DefenseCardId,
  DefenseCardInstance,
  OffenseCardDef,
  OffenseCardId,
  OffenseCardInstance,
  RelativeZone,
} from './types';

export const OFFENSE_CARDS: Record<OffenseCardId, OffenseCardDef> = {
  backhand: {
    id: 'backhand',
    name: 'Backhand',
    nameIt: 'Rovescio',
    legacyName: 'Backhand',
    deck: 'offense',
    category: 'safe',
    quantity: 6,
    sc: 0,
    hasSpecialRule: false,
    advance: 'one_zone',
    isBreakMark: false,
    isHuck: false,
    grantsFreeThrow: false,
    description: 'Lancio sicuro. Avanza di 1 zona.',
  },
  forehand: {
    id: 'forehand',
    name: 'Forehand',
    nameIt: 'Dritto',
    legacyName: 'Forehand',
    deck: 'offense',
    category: 'safe',
    quantity: 6,
    sc: 0,
    hasSpecialRule: false,
    advance: 'one_zone',
    isBreakMark: false,
    isHuck: false,
    grantsFreeThrow: false,
    description: 'Lancio sicuro. Avanza di 1 zona.',
  },
  hammer: {
    id: 'hammer',
    name: 'Hammer',
    nameIt: 'Hammer',
    legacyName: 'Hammer',
    deck: 'offense',
    category: 'safe',
    quantity: 4,
    sc: 0,
    hasSpecialRule: false,
    advance: 'one_zone',
    isBreakMark: false,
    isHuck: false,
    grantsFreeThrow: false,
    description: 'Lancio rovesciato sicuro. Avanza di 1 zona.',
  },
  scoober: {
    id: 'scoober',
    name: 'Scoober',
    nameIt: 'Scoober',
    legacyName: 'Scoober',
    deck: 'offense',
    category: 'safe',
    quantity: 2,
    sc: 0,
    hasSpecialRule: false,
    advance: 'one_zone',
    isBreakMark: false,
    isHuck: false,
    grantsFreeThrow: false,
    description: 'Lancio corto sopra la marca. Avanza di 1 zona.',
  },
  break_backhand: {
    id: 'break_backhand',
    name: 'Break Backhand',
    nameIt: 'Buco di rovescio',
    legacyName: 'Break-Mark Backhand',
    deck: 'offense',
    category: 'risky',
    quantity: 3,
    sc: 4,
    hasSpecialRule: true,
    advance: 'one_zone',
    isBreakMark: true,
    isHuck: false,
    grantsFreeThrow: true,
    description:
      'Serve 4 o più al dado. Se completato: avanza di 1 zona, rompe la Sideline Trap e regala un Free Throw al turno successivo (difesa bloccata tranne Layout D / Travel).',
  },
  break_forehand: {
    id: 'break_forehand',
    name: 'Break Forehand',
    nameIt: 'Buco di dritto',
    legacyName: 'Break-Mark Forehand',
    deck: 'offense',
    category: 'risky',
    quantity: 3,
    sc: 4,
    hasSpecialRule: true,
    advance: 'one_zone',
    isBreakMark: true,
    isHuck: false,
    grantsFreeThrow: true,
    description:
      'Serve 4 o più al dado. Se completato: avanza di 1 zona, rompe la Sideline Trap e regala un Free Throw al turno successivo (difesa bloccata tranne Layout D / Travel).',
  },
  blade: {
    id: 'blade',
    name: 'Blade',
    nameIt: 'Lama',
    legacyName: 'Knife',
    deck: 'offense',
    category: 'risky',
    quantity: 2,
    sc: 3,
    hasSpecialRule: false,
    advance: 'one_zone',
    isBreakMark: false,
    isHuck: false,
    grantsFreeThrow: false,
    description: 'Lancio a taglio verticale: serve 3 o più al dado. Avanza di 1 zona.',
  },
  huck: {
    id: 'huck',
    name: 'Huck',
    nameIt: 'Sparone',
    legacyName: 'Huck',
    deck: 'offense',
    category: 'special',
    quantity: 3,
    sc: 4,
    scByRelZone: { 0: 5, 1: 4, 2: 3 },
    hasSpecialRule: false,
    advance: 'end_zone',
    isBreakMark: false,
    isHuck: true,
    grantsFreeThrow: false,
    description:
      'Lancio lungo fino alla End Zone avversaria! Al dado serve almeno 5 dalla propria End Zone, 4 dalla propria metà, 3 dalla metà difensiva. Ignora Reset e non beneficia del Free Throw.',
  },
  break_huck: {
    id: 'break_huck',
    name: 'Break Huck',
    nameIt: 'Buco lungo',
    legacyName: 'Break-Mark Huck',
    deck: 'offense',
    category: 'special',
    quantity: 3,
    sc: 5,
    scByRelZone: { 0: 6, 1: 5, 2: 4 },
    hasSpecialRule: false,
    advance: 'end_zone',
    isBreakMark: true,
    isHuck: true,
    grantsFreeThrow: false,
    description:
      'Lancio lungo di break fino alla End Zone! Al dado serve almeno 6 dalla propria End Zone, 5 dalla propria metà, 4 dalla metà difensiva. Rompe la Sideline Trap ma non concede Free Throw.',
  },
};

export const DEFENSE_CARDS: Record<DefenseCardId, DefenseCardDef> = {
  break_backhand_d: {
    id: 'break_backhand_d',
    name: 'Break Backhand D',
    nameIt: 'D sul buco di rovescio',
    legacyName: 'Break-Mark Backhand Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 2,
    dc: 1,
    hasSpecialRule: false,
    effectiveAgainst: ['break_backhand'],
    effectiveLabel: 'Break Backhand',
    description: '+1 alla difficoltà contro Break Backhand.',
  },
  break_forehand_d: {
    id: 'break_forehand_d',
    name: 'Break Forehand D',
    nameIt: 'D sul buco di dritto',
    legacyName: 'Break-Mark Forehand Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 2,
    dc: 1,
    hasSpecialRule: false,
    effectiveAgainst: ['break_forehand'],
    effectiveLabel: 'Break Forehand',
    description: '+1 alla difficoltà contro Break Forehand.',
  },
  blade_d: {
    id: 'blade_d',
    name: 'Blade D',
    nameIt: 'D sulla lama',
    legacyName: 'Knife Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 1,
    dc: 2,
    hasSpecialRule: false,
    effectiveAgainst: ['blade'],
    effectiveLabel: 'Blade',
    description: '+2 alla difficoltà contro Blade.',
  },
  backhand_d: {
    id: 'backhand_d',
    name: 'Backhand D',
    nameIt: 'D sul rovescio',
    legacyName: 'Backhand Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 2,
    dc: 3,
    hasSpecialRule: false,
    effectiveAgainst: ['backhand'],
    effectiveLabel: 'Backhand',
    description: '+3 alla difficoltà contro Backhand.',
  },
  forehand_d: {
    id: 'forehand_d',
    name: 'Forehand D',
    nameIt: 'D sul dritto',
    legacyName: 'Forehand Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 2,
    dc: 3,
    hasSpecialRule: false,
    effectiveAgainst: ['forehand'],
    effectiveLabel: 'Forehand',
    description: '+3 alla difficoltà contro Forehand.',
  },
  hammer_d: {
    id: 'hammer_d',
    name: 'Hammer D',
    nameIt: "D sull'hammer",
    legacyName: 'Hammer Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 3,
    dc: 3,
    hasSpecialRule: false,
    effectiveAgainst: ['hammer'],
    effectiveLabel: 'Hammer',
    description: '+3 alla difficoltà contro Hammer.',
  },
  scoober_d: {
    id: 'scoober_d',
    name: 'Scoober D',
    nameIt: 'D sullo scoober',
    legacyName: 'Scoober Defense',
    deck: 'defense',
    category: 'simple',
    quantity: 1,
    dc: 3,
    hasSpecialRule: false,
    effectiveAgainst: ['scoober'],
    effectiveLabel: 'Scoober',
    description: '+3 alla difficoltà contro Scoober.',
  },
  lockdown_backhand_d: {
    id: 'lockdown_backhand_d',
    name: 'Lockdown Backhand D',
    nameIt: 'D dura sul rovescio',
    legacyName: 'Hard Backhand Defense',
    deck: 'defense',
    category: 'strong',
    quantity: 2,
    dc: 4,
    hasSpecialRule: false,
    effectiveAgainst: ['backhand'],
    effectiveLabel: 'Solo Backhand (no Break)',
    description: '+4 alla difficoltà solo contro Backhand normale (non contro Break Backhand).',
  },
  lockdown_forehand_d: {
    id: 'lockdown_forehand_d',
    name: 'Lockdown Forehand D',
    nameIt: 'D dura sul dritto',
    legacyName: 'Hard Forehand Defense',
    deck: 'defense',
    category: 'strong',
    quantity: 2,
    dc: 4,
    hasSpecialRule: false,
    effectiveAgainst: ['forehand'],
    effectiveLabel: 'Solo Forehand (no Break)',
    description: '+4 alla difficoltà solo contro Forehand normale (non contro Break Forehand).',
  },
  travel: {
    id: 'travel',
    name: 'Travel',
    nameIt: 'Travel',
    legacyName: 'Travelling',
    deck: 'defense',
    category: 'special',
    quantity: 3,
    dc: null,
    hasSpecialRule: true,
    effectiveAgainst: [
      'backhand',
      'forehand',
      'hammer',
      'scoober',
      'break_backhand',
      'break_forehand',
      'blade',
      'huck',
      'break_huck',
    ],
    effectiveLabel: 'Tutti i lanci + Free Throw',
    description: 'Chiamata di Travel! Annulla il lancio senza tiro di dado (valido anche su Free Throw). L’attacco resta in possesso e deve giocare un’altra carta.',
  },
  reset: {
    id: 'reset',
    name: 'Reset',
    nameIt: 'Reset',
    legacyName: 'Dump',
    deck: 'defense',
    category: 'special',
    quantity: 5,
    dc: null,
    hasSpecialRule: true,
    effectiveAgainst: ['backhand', 'forehand', 'hammer', 'scoober', 'blade'],
    effectiveLabel: 'Tutti tranne Break e Huck',
    description: 'Forza uno scarico/reset: annulla il lancio (nessun tiro di dado, tranne contro Break e Huck).',
  },
  stall_out: {
    id: 'stall_out',
    name: 'Stall-Out',
    nameIt: 'Stall out',
    legacyName: 'Stall',
    deck: 'defense',
    category: 'special',
    quantity: 1,
    dc: null,
    hasSpecialRule: true,
    effectiveAgainst: [
      'backhand',
      'forehand',
      'hammer',
      'scoober',
      'break_backhand',
      'break_forehand',
      'blade',
      'huck',
      'break_huck',
    ],
    effectiveLabel: 'Tutti i lanci (non Free Throw)',
    description: 'Conteggio a 10! Turnover immediato nella posizione del lanciatore (nessun dado). Mantiene eventuale Trap.',
  },
  sideline_trap: {
    id: 'sideline_trap',
    name: 'Sideline Trap',
    nameIt: 'Trappato linea',
    legacyName: 'Trap',
    deck: 'defense',
    category: 'special',
    quantity: 4,
    dc: 0,
    hasSpecialRule: true,
    effectiveAgainst: ['backhand', 'forehand', 'hammer', 'scoober', 'blade'],
    effectiveLabel: 'Tutti tranne Break e Huck',
    description:
      'Se il lancio è completato e non fa meta, intrappola l’attacco sulla linea laterale: al turno dopo può giocare solo una carta Break (altrimenti Stall!). Non ha effetto su Break e Huck.',
  },
  layout_d: {
    id: 'layout_d',
    name: 'Layout D',
    nameIt: 'Layout D',
    legacyName: 'LayOut D',
    deck: 'defense',
    category: 'special',
    quantity: 1,
    dc: null,
    hasSpecialRule: true,
    effectiveAgainst: [
      'backhand',
      'forehand',
      'hammer',
      'scoober',
      'break_backhand',
      'break_forehand',
      'blade',
      'huck',
      'break_huck',
    ],
    effectiveLabel: 'Tutti i lanci + Free Throw',
    description: 'Intercetto in tuffo! Turnover immediato senza tiro di dado nella zona in cui il disco sarebbe stato ricevuto (valido anche su Free Throw).',
  },
};

export const ALL_OFFENSE_CARD_LIST: OffenseCardDef[] = Object.values(OFFENSE_CARDS);
export const ALL_DEFENSE_CARD_LIST: DefenseCardDef[] = Object.values(DEFENSE_CARDS);

export function getCardDefinition(typeId: CardTypeId): OffenseCardDef | DefenseCardDef {
  if (typeId in OFFENSE_CARDS) {
    return OFFENSE_CARDS[typeId as OffenseCardId];
  }
  return DEFENSE_CARDS[typeId as DefenseCardId];
}

/**
 * Sapuc: every time the deck is shuffled, each Huck has this chance of being him. His throw is
 * always caught in the end zone and the defense can't answer. 0 takes him out of the game.
 */
const SAPUC_CHANCE = 0.1;
const SAPUC_MARK = '_sapuc';
export const isSapuc = (uid: string | null | undefined): boolean => !!uid?.endsWith(SAPUC_MARK);

/** For a deck just shuffled: who is behind each Huck this time. */
export function dealSapuc<T extends CardTypeId>(
  deck: CardInstance<T>[],
  rng: () => number,
): CardInstance<T>[] {
  return deck.map((card) => {
    if (card.typeId !== 'huck') return card;
    const uid = card.uid.replace(SAPUC_MARK, '');
    return { ...card, uid: rng() > 1 - SAPUC_CHANCE ? uid + SAPUC_MARK : uid };
  });
}

/** With `uid`, a special card goes by its own name. */
export function getCardName(typeId: CardTypeId, uid?: string | null): string {
  if (isSapuc(uid)) return 'Sapuc';
  const def = getCardDefinition(typeId);
  return tr(def.nameIt, def.name);
}

export function getCardNameText(typeId: CardTypeId): Text {
  const def = getCardDefinition(typeId);
  return text(def.nameIt, def.name);
}

export function getOffenseSkillCoefficient(cardId: OffenseCardId, relZone: RelativeZone): number {
  const def = OFFENSE_CARDS[cardId];
  if (def.scByRelZone) {
    const clamped = (relZone > 2 ? 2 : relZone) as 0 | 1 | 2;
    return def.scByRelZone[clamped];
  }
  return def.sc;
}

export function buildOffenseDeck(): OffenseCardInstance[] {
  const deck: OffenseCardInstance[] = [];
  for (const def of ALL_OFFENSE_CARD_LIST) {
    for (let i = 1; i <= def.quantity; i += 1) {
      deck.push({ uid: `off_${def.id}_${i}`, typeId: def.id });
    }
  }
  return deck;
}

export function buildDefenseDeck(): DefenseCardInstance[] {
  const deck: DefenseCardInstance[] = [];
  for (const def of ALL_DEFENSE_CARD_LIST) {
    for (let i = 1; i <= def.quantity; i += 1) {
      deck.push({ uid: `def_${def.id}_${i}`, typeId: def.id });
    }
  }
  return deck;
}
