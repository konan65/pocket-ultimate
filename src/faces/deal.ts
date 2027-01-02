import type { CardTypeId } from '../engine/types';

/** Le carte a giro tra i volti, una ciascuno finché non finiscono. */
export function dealCards(faceCount: number, cards: readonly CardTypeId[], random = Math.random): CardTypeId[][] {
  const hands: CardTypeId[][] = Array.from({ length: faceCount }, () => []);
  if (faceCount === 0) return hands;
  const deck = [...cards];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  deck.forEach((card, i) => hands[i % faceCount].push(card));
  return hands;
}
