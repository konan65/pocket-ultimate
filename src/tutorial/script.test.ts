import { describe, expect, it } from 'vitest';
import type { GameState } from '../engine/types';
import { TUTORIAL_STEPS, applyTutorialAction, createTutorialState, getStepAction } from './script';

describe('Tutorial', () => {
  it('segue il copione dall’inizio alla fine', () => {
    let state: GameState = createTutorialState();
    const outcomes: string[] = [];
    for (const step of TUTORIAL_STEPS) {
      if (step.kind === 'select') continue;
      state = applyTutorialAction(state, getStepAction(state, step), step.roll);
      outcomes.push(`${step.action}:${state.lastResolution?.outcome}`);
    }
    expect(outcomes).toEqual([
      'PLAY_OFFENSE_CARD:info',
      'PLAY_DEFENSE_CARD:info',
      'ROLL_OFFENSE_THROW:complete',
      'PLAY_OFFENSE_CARD:info',
      'PLAY_DEFENSE_CARD:score',
      'ROLL_PULL:pull',
      'PLAY_OFFENSE_CARD:info',
      'PLAY_DEFENSE_CARD:info',
      'ROLL_OFFENSE_THROW:turnover',
    ]);
    expect(state.scores).toEqual([1, 0]);
    expect(state.attacker).toBe(0);
  });

  it('usa un mazzo completo, senza doppioni', () => {
    const s = createTutorialState();
    const uids = [
      ...s.offenseDeck,
      ...s.defenseDeck,
      ...s.hands.flatMap((h) => [...h.offense, ...h.defense]),
    ].map((c) => c.uid);
    expect(new Set(uids).size).toBe(63);
  });
});
