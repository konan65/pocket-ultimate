import { buildDefenseDeck, buildOffenseDeck } from '../engine/cards';
import { applyAction, createInitialGameState } from '../engine/engine';
import type {
  CardInstance,
  CardTypeId,
  GameState,
  OffenseCardId,
  DefenseCardId,
  PlayerAction,
} from '../engine/types';

/** The learner is always player 0, attacking left to right. */
export const LEARNER = 0;

export interface TutorialStep {
  text: string;
  /** Shown when the learner tries something else */
  hint?: string;
  /** 'select': read a card. 'play': the learner acts. 'auto': the opponent acts by itself. */
  kind: 'select' | 'play' | 'auto';
  /** Card to tap, play or have the opponent play */
  card?: CardTypeId;
  action: PlayerAction['type'];
  /** Rigged die, so that everyone sees the same story */
  roll?: number;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    kind: 'select',
    card: 'backhand',
    action: 'PLAY_OFFENSE_CARD',
    text: 'Attacchi tu: porta il disco fino a META. Tocca Backhand una volta per leggerla.',
    hint: 'Per ora tocca Backhand, la carta che lampeggia.',
  },
  {
    kind: 'play',
    card: 'backhand',
    action: 'PLAY_OFFENSE_CARD',
    text: 'In giallo leggi cosa succede. Ora giocala: due tocchi veloci sulla carta, oppure “Gioca”.',
    hint: 'Per ora gioca Backhand, la carta che lampeggia.',
  },
  {
    kind: 'auto',
    card: 'backhand_d',
    action: 'PLAY_DEFENSE_CARD',
    text: 'L’avversario risponde con una carta difesa...',
  },
  {
    kind: 'play',
    action: 'ROLL_OFFENSE_THROW',
    roll: 5,
    text: 'Backhand D è la difesa giusta contro Backhand: adesso ti serve 3 o più. Tira il dado!',
  },
  {
    kind: 'play',
    card: 'hammer',
    action: 'PLAY_OFFENSE_CARD',
    text: 'Con 5 ce l’hai fatta: avanzi di una zona. Manca un passaggio, gioca Hammer!',
    hint: 'Per ora gioca Hammer, la carta che lampeggia.',
  },
  {
    kind: 'auto',
    card: 'scoober_d',
    action: 'PLAY_DEFENSE_CARD',
    text: 'L’avversario risponde...',
  },
  {
    kind: 'play',
    action: 'ROLL_PULL',
    roll: 4,
    text: 'META! La sua difesa era quella sbagliata, quindi niente dado. Chi segna poi difende: lancia il Pull.',
  },
  {
    kind: 'auto',
    card: 'forehand',
    action: 'PLAY_OFFENSE_CARD',
    text: 'Con 4 l’avversario riparte dalla sua End Zone. Sta scegliendo un lancio...',
  },
  {
    kind: 'play',
    card: 'forehand_d',
    action: 'PLAY_DEFENSE_CARD',
    text: 'Ora difendi. Le carte grigie qui non servono: gioca Forehand D, così dovrà fare 3 o più.',
    hint: 'Per ora gioca Forehand D, la carta che lampeggia.',
  },
  {
    kind: 'auto',
    action: 'ROLL_OFFENSE_THROW',
    roll: 2,
    text: 'Tocca al suo dado: gli serve 3 o più...',
  },
];

function take<T extends CardTypeId>(deck: CardInstance<T>[], ids: T[]): CardInstance<T>[] {
  return ids.map((id) => deck.splice(deck.findIndex((c) => c.typeId === id), 1)[0]);
}

/** A match already past its first Pull, with hands arranged for the lesson. */
export function createTutorialState(): GameState {
  const offenseDeck = buildOffenseDeck();
  const defenseDeck = buildDefenseDeck();
  const offense = (ids: OffenseCardId[]) => take(offenseDeck, ids);
  const defense = (ids: DefenseCardId[]) => take(defenseDeck, ids);
  return {
    ...createInitialGameState({ scoreLimit: 7, startingAttacker: LEARNER }),
    hands: [
      {
        offense: offense(['huck', 'backhand', 'break_forehand', 'hammer', 'blade']),
        defense: defense(['hammer_d', 'forehand_d', 'travel', 'blade_d', 'reset']),
      },
      {
        offense: offense(['forehand', 'backhand', 'hammer', 'scoober', 'huck']),
        defense: defense(['backhand_d', 'scoober_d', 'reset', 'sideline_trap', 'stall_out']),
      },
    ],
    offenseDeck,
    defenseDeck,
    discZone: 1,
    prevDiscZone: 0,
    phase: 'OFFENSE_PLAY',
    lastResolution: null,
  };
}

/** Uid of the card this step is about, in the hand of whoever has to act. */
export function getStepCardUid(state: GameState, step: TutorialStep): string | null {
  const player = step.kind === 'auto' ? 1 : LEARNER;
  const { offense, defense } = state.hands[player];
  return [...offense, ...defense].find((c) => c.typeId === step.card)?.uid ?? null;
}

/** The only move that carries the lesson on from this step. */
export function getStepAction(state: GameState, step: TutorialStep): PlayerAction {
  const player = step.kind === 'auto' ? 1 : LEARNER;
  return {
    type: step.action,
    player,
    ...(step.card ? { cardUid: getStepCardUid(state, step) } : {}),
  } as PlayerAction;
}

export function applyTutorialAction(
  state: GameState,
  action: PlayerAction,
  roll: number | undefined,
): GameState {
  return applyAction(state, action, roll ? () => (roll - 0.5) / 6 : Math.random);
}
