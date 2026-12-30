import { describe, expect, it } from 'vitest';
import { describeDefenseEffect, withTeamNames } from '../components/gameText';
import { TEAMS } from '../teams';
import { chooseBotAction } from './bot';
import {
  applyAction,
  createInitialGameState,
  getActingPlayer,
  getClashDifficulty,
  getTargetRelZone,
  isDefenseCardPlayable,
  isOffenseCardPlayable,
} from './engine';

/** Small deterministic generator, so a failing match can be replayed. */
function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Funzioni condivise tra motore e interfaccia', () => {
  it('calcola la difficoltà dello scontro', () => {
    expect(getClashDifficulty('backhand', 'backhand_d', 0)).toEqual({ sc: 0, dc: 3, needed: 3 });
    expect(getClashDifficulty('backhand', 'forehand_d', 0).needed).toBe(0);
    expect(getClashDifficulty('huck', 'reset', 0).needed).toBe(5);
    expect(getClashDifficulty('break_backhand', 'lockdown_backhand_d', 1).needed).toBe(4);
  });

  it('calcola la zona di arrivo del lancio', () => {
    expect(getTargetRelZone('backhand', 0)).toBe(1);
    expect(getTargetRelZone('backhand', 2)).toBe(3);
    expect(getTargetRelZone('huck', 0)).toBe(3);
  });

  it('riconosce le carte giocabili in Trap e contro Free Throw', () => {
    expect(isOffenseCardPlayable('backhand', true)).toBe(false);
    expect(isOffenseCardPlayable('break_huck', true)).toBe(true);
    expect(isDefenseCardPlayable('reset', true)).toBe(false);
    expect(isDefenseCardPlayable('travel', true)).toBe(true);
  });

  it('spiega l’effetto della difesa', () => {
    expect(describeDefenseEffect('backhand_d', 'backhand', 0, false)).toBe('Backhand riesce con 3+.');
    expect(describeDefenseEffect('backhand_d', 'hammer', 0, false)).toMatch(/^Nessun effetto/);
    expect(describeDefenseEffect('reset', 'huck', 0, false)).toMatch(/^Nessun effetto/);
    expect(describeDefenseEffect('sideline_trap', 'hammer', 0, false)).toMatch(/intrappolato/);
    expect(describeDefenseEffect('sideline_trap', 'hammer', 2, false)).toMatch(/^Nessun effetto/);
  });

  it('mostra i nomi delle squadre al posto dei numeri', () => {
    const [a, b] = TEAMS;
    expect(withTeamNames('Squadra 1 contro Squadra 2', [a, b])).toBe(`${a.name} contro ${b.name}`);
    expect(withTeamNames('Squadra 2', [a, a])).toBe(`${a.name} (2)`);
  });
});

describe('Partite complete tra due CPU', () => {
  it('finiscono sempre, senza mosse illegali né carte perse', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const rng = seededRng(seed);
      let state = createInitialGameState({ scoreLimit: 5, rng });
      let steps = 0;
      while (state.phase !== 'GAME_OVER') {
        const action = chooseBotAction(state, getActingPlayer(state)!);
        expect(action, `seed ${seed}, passo ${steps}`).not.toBeNull();
        state = applyAction(state, action!, rng);
        const cards =
          state.offenseDeck.length + state.offenseDiscard.length +
          state.defenseDeck.length + state.defenseDiscard.length +
          state.hands.reduce((n, h) => n + h.offense.length + h.defense.length, 0) +
          (state.pendingOffenseCard ? 1 : 0) + (state.pendingDefenseCard ? 1 : 0);
        expect(cards, `seed ${seed}, passo ${steps}`).toBe(63);
        steps += 1;
        expect(steps).toBeLessThan(2000);
      }
    }
  });
});
