import { drawCard } from '../art/cardArt';
import { FONT, toKit, type G } from '../art/paint';
import { describeDefenseShort, describeOffenseShort } from '../components/gameText';
import { OFFENSE_CARDS, getCardName } from '../engine/cards';
import type { DefenseCardId, OffenseCardId } from '../engine/types';
import type { TeamConfig } from '../teams';
import type { MyCard } from './store';

export const CARD_W = 600;
export const CARD_H = 880;
/** The picture inside the card */
export const ART = { x: 18, y: 104, w: CARD_W - 36, h: CARD_H - 104 - 100 };

/** The card as it looks in the hand, large enough to be saved. */
export function drawWholeCard(g: G, card: MyCard, team: TeamConfig): void {
  const offense = card.cardId in OFFENSE_CARDS;
  g.clearRect(0, 0, CARD_W, CARD_H);
  g.save();
  g.beginPath();
  g.roundRect(0, 0, CARD_W, CARD_H, 46);
  g.clip();
  g.fillStyle = '#fff';
  g.fillRect(0, 0, CARD_W, CARD_H);

  g.fillStyle = '#2c2140';
  g.textBaseline = 'middle';
  const name = getCardName(card.cardId);
  let size = 50;
  do g.font = `900 ${size}px ${FONT}, sans-serif`; while (g.measureText(name).width > CARD_W - 64 && (size -= 2) > 20);
  g.fillText(name, 32, 56);

  g.save();
  g.beginPath();
  g.roundRect(ART.x, ART.y, ART.w, ART.h, 20);
  g.clip();
  g.translate(ART.x, ART.y);
  drawCard(g, ART.w, ART.h, card.cardId, toKit(team), undefined, card);
  g.restore();

  g.fillStyle = offense ? '#f0506e' : '#3b82f6';
  g.beginPath();
  g.roundRect(18, CARD_H - 86, CARD_W - 36, 68, [14, 14, 32, 32]);
  g.fill();
  g.fillStyle = '#fff';
  const label = offense ? describeOffenseShort(card.cardId as OffenseCardId) : describeDefenseShort(card.cardId as DefenseCardId);
  size = 34;
  do g.font = `900 ${size}px ${FONT}, sans-serif`; while (g.measureText(label).width > CARD_W - 90 && (size -= 2) > 16);
  g.fillText(label, 44, CARD_H - 51);
  g.restore();
}
