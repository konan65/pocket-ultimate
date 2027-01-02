import { text, type Text } from '../i18n';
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
  text: Text;
  /** Shown when the learner tries something else */
  hint?: Text;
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
    text: text('Porta il disco fino a META. Tocca Rovescio una volta per leggerla.', 'Take the disc to the GOAL. Tap Backhand once to read it.'),
    hint: text('Per ora tocca Rovescio, la carta che lampeggia.', 'For now tap Backhand, the flashing card.'),
  },
  {
    kind: 'play',
    card: 'backhand',
    action: 'PLAY_OFFENSE_CARD',
    text: text('In giallo leggi cosa succede. Giocala con due tocchi veloci, o con “Gioca”.', 'The yellow text tells what happens. Play it with two quick taps, or with “Play”.'),
    hint: text('Per ora gioca Rovescio, la carta che lampeggia.', 'For now play Backhand, the flashing card.'),
  },
  {
    kind: 'auto',
    card: 'backhand_d',
    action: 'PLAY_DEFENSE_CARD',
    text: text('L’avversario risponde con una carta difesa...', 'Your opponent answers with a defense card...'),
  },
  {
    kind: 'play',
    action: 'ROLL_OFFENSE_THROW',
    roll: 5,
    text: text('Ahi, è la difesa giusta: adesso ti serve 3 o più. Tocca il dado!', 'Ouch, the right defense: now you need 3 or more. Tap the die!'),
  },
  {
    kind: 'play',
    card: 'hammer',
    action: 'PLAY_OFFENSE_CARD',
    text: text('Hai fatto 5, passaggio riuscito! Ne manca uno: gioca Hammer.', 'You rolled a 5, pass complete! One more to go: play Hammer.'),
    hint: text('Per ora gioca Hammer, la carta che lampeggia.', 'For now play Hammer, the flashing card.'),
  },
  {
    kind: 'auto',
    card: 'scoober_d',
    action: 'PLAY_DEFENSE_CARD',
    text: text('L’avversario risponde...', 'Your opponent answers...'),
  },
  {
    kind: 'play',
    action: 'ROLL_PULL',
    roll: 4,
    text: text('META! Difesa sbagliata, niente dado. Chi segna poi difende: tocca il dado per il Pull.', 'GOAL! Wrong defense, no roll needed. After scoring you defend: tap the die to pull.'),
  },
  {
    kind: 'auto',
    card: 'forehand',
    action: 'PLAY_OFFENSE_CARD',
    text: text('Con 4 riparte dalla sua End Zone. Ora sceglie un lancio...', 'With a 4 they start from their end zone. Now they pick a throw...'),
  },
  {
    kind: 'play',
    card: 'forehand_d',
    action: 'PLAY_DEFENSE_CARD',
    text: text('“No effetto” vuol dire che ora non serve. Gioca D sul dritto: dovrà fare 3 o più.', '“No effect” means it’s no use now. Play Forehand D: they’ll need 3 or more.'),
    hint: text('Per ora gioca D sul dritto, la carta che lampeggia.', 'For now play Forehand D, the flashing card.'),
  },
  {
    kind: 'auto',
    action: 'ROLL_OFFENSE_THROW',
    roll: 2,
    text: text('Tocca al suo dado: gli serve 3 o più...', 'Their roll: they need 3 or more...'),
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
