import { DEFENSE_CARDS, OFFENSE_CARDS, getOffenseSkillCoefficient, isSapuc } from './cards';
import {
  getPlayableDefenseCardUids,
  getPlayableOffenseCardUids,
  toRelZone,
} from './engine';
import type { GameState, PlayerAction, PlayerIndex } from './types';

/**
 * Picks a tactical action for the CPU player based on the current GameState.
 * Returns null if it is not the bot's turn to act.
 */
export function chooseBotAction(
  state: GameState,
  botIndex: PlayerIndex,
): PlayerAction | null {
  switch (state.phase) {
    case 'FLIP_CALL':
      if (state.flip?.caller !== botIndex) return null;
      return { type: 'CALL_FLIP', player: botIndex, call: Math.random() < 0.5 ? 'same' : 'different' };

    case 'FLIP_CHOICE': {
      if (state.flip?.winner !== botIndex) return null;
      // With two safe throws in hand it is worth starting with the disc
      const safe = state.hands[botIndex].offense.filter((c) => OFFENSE_CARDS[c.typeId].sc === 0 && !OFFENSE_CARDS[c.typeId].isHuck);
      return { type: 'CHOOSE_START', player: botIndex, choice: safe.length >= 2 ? 'attack' : 'defend' };
    }

    case 'PULL_ROLL':
      if (state.defender !== botIndex) return null;
      return { type: 'ROLL_PULL', player: botIndex };

    case 'PULL_6_CHOICE': {
      if (state.defender !== botIndex) return null;
      // Option A (trap in EZ) puts immediate pressure, Option B risks 33% turnover
      const choice = state.scores[botIndex] < state.scores[state.attacker]
        ? 'DROP_PULL_ROLL'
        : 'TRAP_IN_ENDZONE';
      return { type: 'CHOOSE_PULL_6', player: botIndex, choice };
    }

    case 'PULL_6_CATCH_ROLL':
      if (state.attacker !== botIndex) return null;
      return { type: 'ROLL_PULL_CATCH', player: botIndex };

    case 'OFFENSE_ROLL':
      if (state.attacker !== botIndex) return null;
      return { type: 'ROLL_OFFENSE_THROW', player: botIndex };

    case 'OFFENSE_PLAY': {
      if (state.attacker !== botIndex) return null;
      const playableUids = getPlayableOffenseCardUids(state);
      const hand = state.hands[botIndex].offense.filter((c) =>
        playableUids.includes(c.uid),
      );
      if (hand.length === 0) return null;

      const relZone = toRelZone(state.discZone, botIndex);

      // Score cards by tactical desirability
      const scored = hand.map((card) => {
        const def = OFFENSE_CARDS[card.typeId];
        const sc = getOffenseSkillCoefficient(card.typeId, relZone);
        let score = isSapuc(card.uid) ? 1000 : 0;

        // If Free Throw is active, safe or blade throws are essentially auto-complete (unless Layout D / Travel)
        if (state.freeThrowActive && !def.isHuck) {
          score += def.grantsFreeThrow ? 90 : 80;
          if (relZone === 2) score += 25; // score immediately!
        } else if (relZone === 2) {
          // One zone away from End Zone: prefer safe throws (SC 0)
          if (def.sc === 0) score += 100;
          else if (def.id === 'huck') score += 55;
          else if (def.id === 'blade') score += 60;
          else score += 45 - sc * 4;
        } else if (relZone === 1) {
          // Own half: safe throws or break to get free throw, occasional huck if desperate
          if (def.sc === 0) score += 85;
          else if (def.grantsFreeThrow) score += 50;
          else if (def.id === 'blade') score += 45;
          else if (def.id === 'huck') score += 30;
          else score += 15;
        } else {
          // Own End Zone (relZone === 0): safe throws strongly preferred
          if (def.sc === 0) score += 95;
          else if (def.id === 'blade') score += 50;
          else if (def.grantsFreeThrow) score += 40;
          else score += 10;
        }

        // Slightly prefer keeping variety; lower SC is safer
        score -= sc * 2;
        return { card, score };
      });

      scored.sort((a, b) => b.score - a.score);
      return {
        type: 'PLAY_OFFENSE_CARD',
        player: botIndex,
        cardUid: scored[0].card.uid,
      };
    }

    case 'DEFENSE_PLAY': {
      if (state.defender !== botIndex) return null;
      if (!state.pendingOffenseCard) return null;

      const offCard = state.pendingOffenseCard;
      const offDef = OFFENSE_CARDS[offCard.typeId];
      const relZone = toRelZone(state.discZone, state.attacker);
      const willScore = relZone === 2 || offDef.isHuck;

      if (state.isFreeThrowClash) {
        const playable = getPlayableDefenseCardUids(state);
        const hand = state.hands[botIndex].defense.filter((c) =>
          playable.includes(c.uid),
        );
        const layout = hand.find((c) => c.typeId === 'layout_d');
        if (layout && willScore) {
          return { type: 'PLAY_DEFENSE_CARD', player: botIndex, cardUid: layout.uid };
        }
        const travel = hand.find((c) => c.typeId === 'travel');
        if (travel && willScore) {
          return { type: 'PLAY_DEFENSE_CARD', player: botIndex, cardUid: travel.uid };
        }
        return { type: 'PASS_FREE_THROW', player: botIndex };
      }

      const hand = state.hands[botIndex].defense;
      if (hand.length === 0) return null;

      const scored = hand.map((card) => {
        const def = DEFENSE_CARDS[card.typeId];
        let score = 0;

        const matches = def.effectiveAgainst.includes(offCard.typeId);

        if (card.typeId === 'layout_d') {
          score = willScore ? 110 : 45;
        } else if (card.typeId === 'stall_out') {
          score = willScore ? 105 : 65;
        } else if (def.category === 'strong' && matches) {
          score = willScore ? 100 : 88;
        } else if (def.category === 'simple' && matches) {
          score = willScore ? 92 : 78 + (def.dc ?? 0);
        } else if (card.typeId === 'reset') {
          score = matches ? (willScore ? 96 : 70) : 5;
        } else if (card.typeId === 'travel') {
          score = willScore ? 85 : 55;
        } else if (card.typeId === 'sideline_trap') {
          score = !willScore && matches && !state.trapped ? 75 : 8;
        } else {
          // Non-matching simple/strong card -> good throwaway if no counter exists
          score = 12 - (def.dc ?? 0);
        }

        return { card, score };
      });

      scored.sort((a, b) => b.score - a.score);
      return {
        type: 'PLAY_DEFENSE_CARD',
        player: botIndex,
        cardUid: scored[0].card.uid,
      };
    }

    case 'GAME_OVER':
      return null;
  }
}
