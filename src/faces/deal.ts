import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST } from '../engine/cards';
import type { CardTypeId } from '../engine/types';

const COPIES = new Map<CardTypeId, number>(
  [...ALL_OFFENSE_CARD_LIST, ...ALL_DEFENSE_CARD_LIST].map((c) => [c.id, c.quantity]),
);

export function shuffledCards(random = Math.random): CardTypeId[] {
  const deck = [...COPIES.keys()];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Le carte di ogni volto. Chi le ha scelte tiene quelle; gli altri si dividono le carte libere, e ne
 * hanno sempre almeno una: finite le libere si raddoppiano quelle con più copie nel mazzo.
 */
export function assignCards(
  faces: ReadonlyArray<{ use: boolean; cards: CardTypeId[] }>,
  deck: readonly CardTypeId[],
  /** Quante foto ha già ogni carta */
  already: (card: CardTypeId) => number = () => 0,
): CardTypeId[][] {
  const hands = faces.map((face) => (face.use ? [...face.cards] : []));
  const waiting = hands.filter((hand, i) => faces[i].use && hand.length === 0);
  if (waiting.length === 0) return hands;
  const count = new Map(deck.map((card) => [card, already(card) + hands.filter((h) => h.includes(card)).length]));
  const free = deck.filter((card) => count.get(card) === 0);
  free.forEach((card, i) => {
    waiting[i % waiting.length].push(card);
    count.set(card, 1);
  });
  for (const hand of waiting.slice(free.length)) {
    const fullness = (card: CardTypeId) => (count.get(card)! + 1) / COPIES.get(card)!;
    const card = deck.reduce((best, c) => (fullness(c) < fullness(best) ? c : best));
    hand.push(card);
    count.set(card, count.get(card)! + 1);
  }
  return hands;
}
