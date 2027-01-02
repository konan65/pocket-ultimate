import { describe, expect, it } from 'vitest';
import {
  ALL_DEFENSE_CARD_LIST,
  ALL_OFFENSE_CARD_LIST,
  buildDefenseDeck,
  buildOffenseDeck,
  dealSapuc,
  getCardName,
  getOffenseSkillCoefficient,
  isSapuc,
} from './cards';
import {
  applyAction,
  createInitialGameState,
  getActingPlayer,
  fromRelZone,
  getPlayableDefenseCardUids,
  getPlayableOffenseCardUids,
  sanitizeStateForPlayer,
  toRelZone,
} from './engine';
import type {
  DefenseCardId,
  DefenseCardInstance,
  GameState,
  OffenseCardId,
  OffenseCardInstance,
} from './types';

function seqRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

/** Converts desired 1..6 d6 roll to an rng() float */
function d6ToRng(face: number): number {
  return (face - 1) / 6 + 0.01;
}

function offCard(typeId: OffenseCardId, uid = `test_${typeId}`): OffenseCardInstance {
  return { uid, typeId };
}

function defCard(typeId: DefenseCardId, uid = `test_${typeId}`): DefenseCardInstance {
  return { uid, typeId };
}

function makeBaseState(overrides: Partial<GameState> = {}): GameState {
  const base = createInitialGameState({
    scoreLimit: 7,
    startingAttacker: 0,
    rng: () => 0.1,
  });
  return {
    ...base,
    ...overrides,
  };
}

describe('Pocket Ultimate - Deck Composition & Separation', () => {
  it('builds exactly 32 offense cards and 31 defense cards', () => {
    const off = buildOffenseDeck();
    const def = buildDefenseDeck();
    expect(off).toHaveLength(32);
    expect(def).toHaveLength(31);
    expect(ALL_OFFENSE_CARD_LIST.reduce((acc, c) => acc + c.quantity, 0)).toBe(32);
    expect(ALL_DEFENSE_CARD_LIST.reduce((acc, c) => acc + c.quantity, 0)).toBe(31);
  });

  it('starts each player with 5 offense and 5 defense cards', () => {
    const state = createInitialGameState({ startingAttacker: 0, rng: () => 0.2 });
    expect(state.hands[0].offense).toHaveLength(5);
    expect(state.hands[0].defense).toHaveLength(5);
    expect(state.hands[1].offense).toHaveLength(5);
    expect(state.hands[1].defense).toHaveLength(5);
    expect(state.offenseDeck).toHaveLength(22);
    expect(state.defenseDeck).toHaveLength(21);
  });

  it('computes Huck and Break Huck SC dynamically by relative zone', () => {
    expect(getOffenseSkillCoefficient('huck', 0)).toBe(5);
    expect(getOffenseSkillCoefficient('huck', 1)).toBe(4);
    expect(getOffenseSkillCoefficient('huck', 2)).toBe(3);

    expect(getOffenseSkillCoefficient('break_huck', 0)).toBe(6);
    expect(getOffenseSkillCoefficient('break_huck', 1)).toBe(5);
    expect(getOffenseSkillCoefficient('break_huck', 2)).toBe(4);
  });
});

describe('Pocket Ultimate - Pull Rules', () => {
  it('handles Pull rolls 1, 2, and 3-5 correctly', () => {
    const s1 = applyAction(
      makeBaseState(),
      { type: 'ROLL_PULL', player: 1 },
      seqRng([d6ToRng(1)]),
    );
    expect(s1.phase).toBe('OFFENSE_PLAY');
    expect(toRelZone(s1.discZone, 0)).toBe(2);

    const s2 = applyAction(
      makeBaseState(),
      { type: 'ROLL_PULL', player: 1 },
      seqRng([d6ToRng(2)]),
    );
    expect(toRelZone(s2.discZone, 0)).toBe(1);

    for (const face of [3, 4, 5]) {
      const s = applyAction(
        makeBaseState(),
        { type: 'ROLL_PULL', player: 1 },
        seqRng([d6ToRng(face)]),
      );
      expect(toRelZone(s.discZone, 0)).toBe(0);
    }
  });

  it('handles Pull roll 6 Option A (Trap in own End Zone) and triggers stall if no break card', () => {
    const stateWithBreak = makeBaseState({
      hands: [
        {
          offense: [
            offCard('break_backhand', 'b1'),
            offCard('backhand', 'a2'),
            offCard('forehand', 'a3'),
            offCard('hammer', 'a4'),
            offCard('scoober', 'a5'),
          ],
          defense: [defCard('reset', 'd1'), defCard('reset', 'd2'), defCard('reset', 'd3'), defCard('reset', 'd4'), defCard('reset', 'd5')],
        },
        {
          offense: [offCard('backhand', 'p1a'), offCard('forehand', 'p1b'), offCard('hammer', 'p1c'), offCard('scoober', 'p1d'), offCard('blade', 'p1e')],
          defense: [defCard('reset', 'p1d1'), defCard('reset', 'p1d2'), defCard('reset', 'p1d3'), defCard('reset', 'p1d4'), defCard('reset', 'p1d5')],
        },
      ],
    });

    let s = applyAction(stateWithBreak, { type: 'ROLL_PULL', player: 1 }, seqRng([d6ToRng(6)]));
    expect(s.phase).toBe('PULL_6_CHOICE');
    s = applyAction(s, { type: 'CHOOSE_PULL_6', player: 1, choice: 'TRAP_IN_ENDZONE' });
    expect(s.phase).toBe('OFFENSE_PLAY');
    expect(s.attacker).toBe(0);
    expect(s.trapped).toBe(true);
    expect(toRelZone(s.discZone, 0)).toBe(0);
    expect(getPlayableOffenseCardUids(s)).toEqual(['b1']);
  });

  it('handles Pull roll 6 Option B: drop on 1-2 turnover in receiver offense half, catch on 3-6', () => {
    const base = makeBaseState();
    let s = applyAction(base, { type: 'ROLL_PULL', player: 1 }, seqRng([d6ToRng(6)]));
    s = applyAction(s, { type: 'CHOOSE_PULL_6', player: 1, choice: 'DROP_PULL_ROLL' });
    expect(s.phase).toBe('PULL_6_CATCH_ROLL');

    const dropped = applyAction(s, { type: 'ROLL_PULL_CATCH', player: 0 }, seqRng([d6ToRng(2)]));
    expect(dropped.attacker).toBe(1);
    expect(dropped.discZone).toBe(1); // was Player 0's offense half (zone 1) -> Player 1's defense half!
    expect(toRelZone(dropped.discZone, 1)).toBe(2);
    expect(dropped.trapped).toBe(false);

    const caught = applyAction(s, { type: 'ROLL_PULL_CATCH', player: 0 }, seqRng([d6ToRng(3)]));
    expect(caught.attacker).toBe(0);
    expect(toRelZone(caught.discZone, 0)).toBe(0);
    expect(caught.trapped).toBe(false);
  });
});

describe('Pocket Ultimate - Clashes, Coefficients & Turnovers', () => {
  it('completes pass automatically without roll when SC + DC = 0', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 1,
      hands: [
        {
          offense: [offCard('backhand', 'o1'), offCard('forehand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('blade', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('forehand_d', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('blade_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    expect(s.phase).toBe('DEFENSE_PLAY');
    // forehand_d has no effect on backhand -> SC 0 + DC 0 = 0 (automatic)
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    expect(s.phase).toBe('OFFENSE_PLAY');
    expect(s.discZone).toBe(2);
    expect(s.attacker).toBe(0);
  });

  it('applies Lockdown Backhand D (+4) ONLY against Backhand, NOT against Break Backhand', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 1,
      hands: [
        {
          offense: [offCard('backhand', 'o_bh'), offCard('break_backhand', 'o_bbh'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('blade', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('lockdown_backhand_d', 'd_hard'), defCard('lockdown_backhand_d', 'd_hard2'), defCard('hammer_d', 'd3'), defCard('scoober_d', 'd4'), defCard('blade_d', 'd5')],
        },
      ],
    });

    // Against Backhand -> SC 0 + DC 4 = 4+
    let s1 = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_bh' });
    s1 = applyAction(s1, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_hard' });
    expect(s1.phase).toBe('OFFENSE_ROLL');
    expect(s1.pendingNeededRoll).toBe(4);

    // Against Break Backhand -> Hard Backhand D does NOT apply -> SC 4 + DC 0 = 4+
    let s2 = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_bbh' });
    s2 = applyAction(s2, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_hard' });
    expect(s2.phase).toBe('OFFENSE_ROLL');
    expect(s2.pendingNeededRoll).toBe(4);
  });

  it('distinguishes Handblock (roll 1 -> thrower zone) from Incomplete Pass (roll >= 2 -> target zone)', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 1, // Player 0 offense half
      hands: [
        {
          offense: [offCard('blade', 'o1'), offCard('forehand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('backhand', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('blade_d', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let clash = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    clash = applyAction(clash, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    expect(clash.pendingNeededRoll).toBe(5); // Blade SC 3 + Blade D DC 2

    // Roll 1 -> Handblock in zone 1 (thrower's zone)
    const handblocked = applyAction(clash, { type: 'ROLL_OFFENSE_THROW', player: 0 }, seqRng([d6ToRng(1)]));
    expect(handblocked.attacker).toBe(1);
    expect(handblocked.discZone).toBe(1);

    // Roll 3 -> Incomplete catch in target zone 2
    const dropped = applyAction(clash, { type: 'ROLL_OFFENSE_THROW', player: 0 }, seqRng([d6ToRng(3)]));
    expect(dropped.attacker).toBe(1);
    expect(dropped.discZone).toBe(2);
  });

  it('handles Handblock in own End Zone by moving possession to offense half', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 0, // Player 0 own End Zone
      hands: [
        {
          offense: [offCard('blade', 'o1'), offCard('forehand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('backhand', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('blade_d', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let clash = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    clash = applyAction(clash, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    const handblocked = applyAction(clash, { type: 'ROLL_OFFENSE_THROW', player: 0 }, seqRng([d6ToRng(1)]));
    expect(handblocked.attacker).toBe(1);
    expect(handblocked.discZone).toBe(1); // Player 0's offense half, NOT zone 0 (which would be instant score!)
  });
});

describe('Pocket Ultimate - Special Rules (6a & 6b)', () => {
  it('Travel cancels offense card without roll and keeps disc stationary', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 2,
      hands: [
        {
          offense: [offCard('huck', 'o1'), offCard('forehand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('backhand', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('travel', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    expect(s.phase).toBe('OFFENSE_PLAY');
    expect(s.attacker).toBe(0);
    expect(s.discZone).toBe(2);
  });

  it('Reset cancels safe/blade throws, but has NO effect on Break or Huck', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 1,
      hands: [
        {
          offense: [offCard('forehand', 'o_fh'), offCard('break_forehand', 'o_bfh'), offCard('huck', 'o_huck'), offCard('scoober', 'o4'), offCard('backhand', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('reset', 'd_res'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    // Against Forehand -> cancelled!
    let s1 = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_fh' });
    s1 = applyAction(s1, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_res' });
    expect(s1.phase).toBe('OFFENSE_PLAY');
    expect(s1.discZone).toBe(1);

    // Against Break Forehand -> no effect, goes to roll SC 4
    let s2 = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_bfh' });
    s2 = applyAction(s2, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_res' });
    expect(s2.phase).toBe('OFFENSE_ROLL');
    expect(s2.pendingNeededRoll).toBe(4);

    // Against Huck -> no effect, goes to roll SC 4 (from own half)
    let s3 = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_huck' });
    s3 = applyAction(s3, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_res' });
    expect(s3.phase).toBe('OFFENSE_ROLL');
    expect(s3.pendingNeededRoll).toBe(4);
  });

  it('Stall-Out causes immediate turnover at thrower position and preserves trapped state', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 2,
      trapped: true,
      hands: [
        {
          offense: [offCard('break_backhand', 'o1'), offCard('forehand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('backhand', 'o5')],
          defense: [],
        },
        {
          offense: [offCard('break_forehand', 'p1_b'), offCard('forehand', 'p1_2'), offCard('hammer', 'p1_3'), offCard('scoober', 'p1_4'), offCard('backhand', 'p1_5')],
          defense: [defCard('stall_out', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    expect(s.attacker).toBe(1);
    expect(s.discZone).toBe(2);
    expect(s.trapped).toBe(true);
  });

  it('Sideline Trap: First Stall -> Second Stall returns disc to original attacker at center one zone back', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 1, // P0 own half -> advances to zone 2 (def half) and gets trapped!
      hands: [
        {
          // P0 has NO break-mark cards
          offense: [offCard('forehand', 'o1'), offCard('backhand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('blade', 'o5')],
          defense: [],
        },
        {
          // P1 ALSO has NO break-mark cards!
          offense: [offCard('forehand', 'p1_1'), offCard('backhand', 'p1_2'), offCard('hammer', 'p1_3'), offCard('scoober', 'p1_4'), offCard('blade', 'p1_5')],
          defense: [defCard('sideline_trap', 'd_trap'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_trap' });

    // P0 advances to zone 2 -> trapped -> no break -> First Stall to P1 in zone 2 -> P1 has no break -> Second Stall back to P0 at center, 1 zone back (zone 1)!
    expect(s.attacker).toBe(0);
    expect(s.discZone).toBe(1);
    expect(s.trapped).toBe(false);
    expect(s.trapStallCount).toBe(0);
  });

  it('Sideline Trap scores normally when offense is in defense half and has no effect on Break/Huck', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 2, // P0 defense half -> 1 step scores!
      hands: [
        {
          offense: [offCard('forehand', 'o1'), offCard('backhand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('blade', 'o5')],
          defense: [],
        },
        {
          offense: [offCard('forehand', 'p1_1'), offCard('backhand', 'p1_2'), offCard('hammer', 'p1_3'), offCard('scoober', 'p1_4'), offCard('blade', 'p1_5')],
          defense: [defCard('sideline_trap', 'd_trap'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_trap' });
    expect(s.scores).toEqual([1, 0]);
    expect(s.phase).toBe('PULL_ROLL');
  });

  it('Break Backhand/Forehand grants Free Throw on next turn; defense limited to Layout D, Travel, or Pass; Huck ignores Free Throw', () => {
    const state = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 0,
      hands: [
        {
          offense: [
            offCard('break_backhand', 'o_bbh'),
            offCard('forehand', 'o_fh'),
            offCard('huck', 'o_huck'),
            offCard('scoober', 'o4'),
            offCard('blade', 'o5'),
          ],
          defense: [],
        },
        {
          offense: [],
          defense: [
            defCard('forehand_d', 'd_fhd'),
            defCard('layout_d', 'd_lay'),
            defCard('travel', 'd_trv'),
            defCard('reset', 'd_res'),
            defCard('stall_out', 'd_stl'),
          ],
        },
      ],
    });

    // Complete Break Backhand on roll 5
    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_bbh' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_res' }); // Reset has no effect on Break
    s = applyAction(s, { type: 'ROLL_OFFENSE_THROW', player: 0 }, seqRng([d6ToRng(5)]));

    expect(s.discZone).toBe(1);
    expect(s.freeThrowActive).toBe(true);

    // Next throw: Forehand -> Free Throw Clash! Defense can only play layout_d, travel, or pass
    let ft = applyAction(s, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_fh' });
    expect(ft.isFreeThrowClash).toBe(true);
    expect(getPlayableDefenseCardUids(ft)).toEqual(['d_lay', 'd_trv']);

    // Passing completes automatically without discarding
    const afterPass = applyAction(ft, { type: 'PASS_FREE_THROW', player: 1 });
    expect(afterPass.discZone).toBe(2);
    expect(afterPass.freeThrowActive).toBe(false);
    expect(afterPass.hands[1].defense).toHaveLength(4); // only d_res was discarded earlier

    // If Layout D is played on Free Throw -> intercepts in target zone (zone 2)
    const afterLayout = applyAction(ft, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd_lay' });
    expect(afterLayout.attacker).toBe(1);
    expect(afterLayout.discZone).toBe(2);

    // If Huck is played while Free Throw is active -> Free Throw does NOT apply!
    let huckClash = applyAction(s, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o_huck' });
    expect(huckClash.isFreeThrowClash).toBe(false);
    expect(getPlayableDefenseCardUids(huckClash)).toHaveLength(4);
  });
});

describe('Pocket Ultimate - Card Drawing, Replenish & Win Condition', () => {
  it('draws 1 card mid-point only when hand drops to 2, and replenishes to 5 after scoring (scorer first)', () => {
    const state = makeBaseState({
      scoreLimit: 2,
      phase: 'OFFENSE_PLAY',
      discZone: 1,
      hands: [
        {
          offense: [offCard('forehand', 'o1'), offCard('backhand', 'o2'), offCard('hammer', 'o3')],
          defense: [defCard('reset', 'p0d1'), defCard('reset', 'p0d2')],
        },
        {
          offense: [offCard('forehand', 'p1o1'), offCard('backhand', 'p1o2')],
          defense: [defCard('backhand_d', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3')],
        },
      ],
    });

    // P0 plays o1 -> hand drops from 3 to 2 -> immediately draws 1 back to 3!
    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    expect(s.hands[0].offense).toHaveLength(3);

    // P1 plays d1 -> hand drops from 3 to 2 -> immediately draws 1 back to 3!
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    expect(s.hands[1].defense).toHaveLength(3);
    expect(s.discZone).toBe(2);

    // P0 scores from zone 2
    s = applyAction(s, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o2' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd2' });

    expect(s.scores).toEqual([1, 0]);
    expect(s.phase).toBe('PULL_ROLL');
    // Both hands replenished to 5 offense and 5 defense
    expect(s.hands[0].offense).toHaveLength(5);
    expect(s.hands[0].defense).toHaveLength(5);
    expect(s.hands[1].offense).toHaveLength(5);
    expect(s.hands[1].defense).toHaveLength(5);
    // Scorer (0) becomes defender for next Pull
    expect(s.defender).toBe(0);
    expect(s.attacker).toBe(1);
    expect(fromRelZone(0, 1)).toBe(3);
  });

  it('ends the game when a player reaches scoreLimit', () => {
    const state = makeBaseState({
      scoreLimit: 1,
      phase: 'OFFENSE_PLAY',
      discZone: 2,
      hands: [
        {
          offense: [offCard('forehand', 'o1'), offCard('backhand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('blade', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('backhand_d', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('blade_d', 'd4'), defCard('reset', 'd5')],
        },
      ],
    });

    let s = applyAction(state, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    expect(s.phase).toBe('GAME_OVER');
    expect(s.winner).toBe(0);
    expect(s.scores).toEqual([1, 0]);
  });

  it('sanitizes state for multiplayer so opponent hidden hands are never exposed while discard piles are public', () => {
    const state = createInitialGameState({ startingAttacker: 0 });
    const viewP1 = sanitizeStateForPlayer(state, 1);

    expect(viewP1.myIndex).toBe(1);
    expect(viewP1.myHand.offense).toHaveLength(5);
    expect(viewP1.myHand.defense).toHaveLength(5);
    expect(viewP1.opponentOffenseCount).toBe(5);
    expect(viewP1.opponentDefenseCount).toBe(5);
    expect(viewP1.offenseDiscard).toEqual([]);
    expect(viewP1.defenseDiscard).toEqual([]);
    expect((viewP1 as unknown as GameState).hands).toBeUndefined();
    expect((viewP1 as unknown as GameState).offenseDeck).toBeUndefined();
  });

  it('tracks lastRollEvent, lastClash, and discard piles across clashes', () => {
    const base = makeBaseState({
      phase: 'OFFENSE_PLAY',
      discZone: 1,
      hands: [
        {
          offense: [offCard('blade', 'o1'), offCard('forehand', 'o2'), offCard('hammer', 'o3'), offCard('scoober', 'o4'), offCard('backhand', 'o5')],
          defense: [],
        },
        {
          offense: [],
          defense: [defCard('blade_d', 'd1'), defCard('hammer_d', 'd2'), defCard('scoober_d', 'd3'), defCard('forehand_d', 'd4'), defCard('backhand_d', 'd5')],
        },
      ],
    });

    let s = applyAction(base, { type: 'PLAY_OFFENSE_CARD', player: 0, cardUid: 'o1' });
    expect(s.lastClash).toBeNull();
    s = applyAction(s, { type: 'PLAY_DEFENSE_CARD', player: 1, cardUid: 'd1' });
    s = applyAction(s, { type: 'ROLL_OFFENSE_THROW', player: 0 }, seqRng([d6ToRng(6)]));

    expect(s.lastRollEvent?.kind).toBe('throw');
    expect(s.lastRollEvent?.value).toBe(6);
    expect(s.lastRollEvent?.needed).toBe(5);
    expect(s.lastRollEvent?.success).toBe(true);
    expect(s.lastClash?.offenseCard).toBe('blade');
    expect(s.lastClash?.defenseCard).toBe('blade_d');
    expect(s.lastClash?.badge.it).toBe('COMPLETO!');
    expect(s.lastClash?.roll).toBe(6);

    const view = sanitizeStateForPlayer(s, 0);
    expect(view.offenseDiscard.map((c) => c.typeId)).toContain('blade');
    expect(view.defenseDiscard.map((c) => c.typeId)).toContain('blade_d');
  });
});

describe('Sapuc, the rare card', () => {
  const sapuc = offCard('huck', 'off_huck_sapuc');

  it('hides behind a Huck, now and then', () => {
    expect(buildOffenseDeck().some((card) => isSapuc(card.uid))).toBe(false);
    expect(dealSapuc([offCard('huck', 'off_huck_1')], () => 0.95)).toEqual([offCard('huck', 'off_huck_1_sapuc')]);
    // Back in the deck he is a Huck like the others, and no other card can be him
    expect(dealSapuc([offCard('huck', 'off_huck_1_sapuc')], () => 0.5)).toEqual([offCard('huck', 'off_huck_1')]);
    expect(dealSapuc([offCard('hammer')], () => 0.95)).toEqual([offCard('hammer')]);
    expect(getCardName('huck', 'off_huck_1_sapuc')).toBe('Sapuc');
  });

  it('can be put in the opening hand to try him', () => {
    const state = createInitialGameState({ startWithSapuc: true });
    expect(isSapuc(state.hands[0].offense[0].uid)).toBe(true);
    const uids = [...state.offenseDeck, ...state.hands[0].offense, ...state.hands[1].offense].map((card) => card.uid.replace('_sapuc', ''));
    expect(new Set(uids).size).toBe(32);
  });

  const play = (player: 0 | 1, overrides: Partial<GameState> = {}) => {
    const base = makeBaseState();
    const hands: GameState['hands'] = [{ ...base.hands[0] }, { ...base.hands[1] }];
    hands[player] = { ...hands[player], offense: [sapuc, offCard('backhand')] };
    const offenseDeck = base.offenseDeck.filter((card) => !isSapuc(card.uid));
    const state = makeBaseState({ phase: 'OFFENSE_PLAY', attacker: player, hands, offenseDeck, discZone: fromRelZone(0, player), ...overrides });
    return { state, next: applyAction(state, { type: 'PLAY_OFFENSE_CARD', player, cardUid: sapuc.uid }, () => 0.5) };
  };

  it.each([0, 1] as const)('scores at once for player %i, without a roll or a defense', (player) => {
    const { next } = play(player);
    expect(next.scores[player]).toBe(1);
    expect(next.scores[1 - player]).toBe(0);
    expect(next.pendingOffenseCard).toBeNull();
    expect(next.lastClash).toMatchObject({ offenseUid: sapuc.uid, outcome: 'score', roll: null, defenseCard: null });
    expect(next.hands[player].offense).toHaveLength(5);
    const everywhere = [...next.offenseDeck, ...next.offenseDiscard, ...next.hands[0].offense, ...next.hands[1].offense];
    expect(everywhere.filter((card) => isSapuc(card.uid))).toHaveLength(1);
  });

  it('can win the match', () => {
    const { next } = play(0, { scores: [6, 2] });
    expect(next).toMatchObject({ phase: 'GAME_OVER', winner: 0 });
  });

  it('stays in hand in a Sideline Trap, like every Huck', () => {
    const { state } = play(0);
    expect(getPlayableOffenseCardUids({ ...state, trapped: true })).not.toContain(sapuc.uid);
  });
});

describe('the disc flip before the first pull', () => {
  const start = (caller: 0 | 1 = 0) => createInitialGameState({ flipCaller: caller });
  /** Numbers below 0.5 land right side up */
  const discs = (a: boolean, b: boolean) => seqRng([a ? 0.1 : 0.9, b ? 0.1 : 0.9]);

  it('opens every match, unless the first attacker is already known', () => {
    expect(start().phase).toBe('FLIP_CALL');
    expect(getActingPlayer(start(1))).toBe(1);
    expect(createInitialGameState({ startingAttacker: 1 })).toMatchObject({ phase: 'PULL_ROLL', attacker: 1 });
  });

  it.each([
    ['same', true, true, 0],
    ['same', false, false, 0],
    ['same', true, false, 1],
    ['different', false, true, 0],
    ['different', true, true, 1],
  ] as const)('calling %s with discs %s/%s makes player %i choose', (call, a, b, winner) => {
    const next = applyAction(start(), { type: 'CALL_FLIP', player: 0, call }, discs(a, b));
    expect(next).toMatchObject({ phase: 'FLIP_CHOICE', flip: { up: [a, b], winner } });
    expect(getActingPlayer(next)).toBe(winner);
  });

  it.each([['attack', 1, 0], ['defend', 0, 1]] as const)('the winner can %s', (choice, attacker, defender) => {
    const landed = applyAction(start(), { type: 'CALL_FLIP', player: 0, call: 'same' }, discs(true, false));
    const next = applyAction(landed, { type: 'CHOOSE_START', player: 1, choice });
    expect(next).toMatchObject({ phase: 'PULL_ROLL', attacker, defender, discZone: fromRelZone(0, attacker) });
    expect(getActingPlayer(next)).toBe(defender);
  });

  it('only listens to who has to call or choose', () => {
    expect(() => applyAction(start(), { type: 'CALL_FLIP', player: 1, call: 'same' })).toThrow();
    expect(() => applyAction(start(), { type: 'ROLL_PULL', player: 1 })).toThrow();
    const landed = applyAction(start(), { type: 'CALL_FLIP', player: 0, call: 'same' }, discs(true, true));
    expect(() => applyAction(landed, { type: 'CHOOSE_START', player: 1, choice: 'attack' })).toThrow();
  });
});
