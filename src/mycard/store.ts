import { useSyncExternalStore } from 'react';
import type { CardTypeId } from '../engine/types';
import type { Sticker } from './cutout';

/** Where the player stands on the card, compared to the first guess */
export interface Place { scale: number; dx: number; dy: number }
export interface MyCard {
  cardId: CardTypeId;
  teamId: string;
  name: string;
  sticker: Sticker;
  place: Place;
}

/** Only in the memory of this page: closing it deletes the photo. */
let current: MyCard | null = null;
const listeners = new Set<() => void>();

export function setMyCard(card: MyCard | null): void {
  current = card;
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** The player's own card, if it is this one. */
export function useMyCard(cardId: CardTypeId, teamId: string): MyCard | null {
  const card = useSyncExternalStore(subscribe, () => current);
  return card?.cardId === cardId && card.teamId === teamId ? card : null;
}
