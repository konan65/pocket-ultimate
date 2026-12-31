import { describe, expect, it } from 'vitest';
import {
  describeDefenseEffect,
  describeOffenseEffect,
  getCardLabel,
  getPlayAction,
  withTeamNames,
} from '../components/gameText';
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
  sanitizeStateForPlayer,
} from './engine';
import type { PublicPlayerView } from './types';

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
    expect(describeDefenseEffect('backhand_d', 'backhand', 0, false)).toBe('Rovescio riesce con 3 o più al dado.');
    expect(describeDefenseEffect('backhand_d', 'hammer', 0, false)).toMatch(/^nessun effetto/);
    expect(describeDefenseEffect('reset', 'huck', 0, false)).toMatch(/^nessun effetto/);
    expect(describeDefenseEffect('sideline_trap', 'hammer', 0, false)).toMatch(/intrappolato/);
    expect(describeDefenseEffect('sideline_trap', 'hammer', 2, false)).toMatch(/^nessun effetto/);
  });

  it('mostra i nomi delle squadre al posto dei numeri', () => {
    const [a, b] = TEAMS;
    expect(withTeamNames('Squadra 1 contro Squadra 2', [a, b])).toBe(`${a.name} contro ${b.name}`);
    expect(withTeamNames('Squadra 2', [a, a])).toBe(`${a.name} (2)`);
  });
});

describe('Etichette delle carte', () => {
  const base = sanitizeStateForPlayer(createInitialGameState({ startingAttacker: 0 }), 0);
  const attacking: PublicPlayerView = { ...base, phase: 'OFFENSE_PLAY' };
  const defending: PublicPlayerView = {
    ...base,
    phase: 'DEFENSE_PLAY',
    myIndex: 1,
    pendingOffenseCard: { uid: 'o', typeId: 'backhand' },
  };
  const off = (typeId: 'backhand' | 'huck') => ({ deck: 'offense', card: { uid: 'a', typeId } }) as const;
  const def = (typeId: 'backhand_d' | 'hammer_d' | 'travel') =>
    ({ deck: 'defense', card: { uid: 'd', typeId } }) as const;

  it('usa parole o numeri del dado al posto delle sigle', () => {
    expect(getCardLabel(attacking, off('backhand')).text).toBe('Sicuro');
    expect(getCardLabel(attacking, off('huck'))).toMatchObject({ text: '5 o più', die: true });
    expect(getCardLabel(attacking, def('backhand_d'))).toMatchObject({ text: 'Difesa +3', die: false });
    expect(getCardLabel(defending, def('backhand_d'))).toMatchObject({ text: '3 o più', die: true });
    expect(getCardLabel(defending, def('hammer_d')).useless).toBe(true);
    expect(getCardLabel(defending, def('travel')).text).toBe('Annulla');
  });

  it('gioca solo le carte permesse in quel momento', () => {
    expect(getPlayAction(attacking, off('huck'))?.type).toBe('PLAY_OFFENSE_CARD');
    expect(getPlayAction({ ...attacking, trapped: true }, off('huck'))).toBeNull();
    expect(getPlayAction(attacking, def('travel'))).toBeNull();
    expect(getPlayAction(defending, def('travel'))?.type).toBe('PLAY_DEFENSE_CARD');
    expect(getPlayAction({ ...defending, isFreeThrowClash: true }, def('hammer_d'))).toBeNull();
  });

  it('spiega dove porta il lancio', () => {
    expect(describeOffenseEffect('huck', 2, false)).toBe(
      'con 3 o più al dado fai meta. La difesa può alzare il numero.',
    );
    expect(describeOffenseEffect('blade', 0, true)).toMatch(/senza dado/);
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

  it('conserva offenseUid e defenseUid in lastClash dopo la risoluzione', () => {
    const rng = seededRng(42);
    let state = createInitialGameState({ scoreLimit: 5, startingAttacker: 0, rng });
    state = applyAction(state, { type: 'ROLL_PULL', player: 1 }, () => 0.5);
    const offCard = state.hands[0].offense[0];
    state = applyAction(
      state,
      { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: offCard.uid },
      rng,
    );
    const defCard = state.hands[1].defense[0];
    state = applyAction(
      state,
      { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: defCard.uid },
      rng,
    );
    if (state.phase === 'OFFENSE_ROLL') {
      state = applyAction(
        state,
        { type: 'ROLL_OFFENSE_THROW', player: 0 },
        () => 0.99,
      );
    }
    expect(state.lastClash).not.toBeNull();
    expect(state.lastClash?.offenseUid).toBe(offCard.uid);
    expect(state.lastClash?.defenseUid).toBe(defCard.uid);
  });
});
