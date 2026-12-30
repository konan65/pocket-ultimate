import {
  DEFENSE_CARDS,
  OFFENSE_CARDS,
  buildDefenseDeck,
  buildOffenseDeck,
  getOffenseSkillCoefficient,
} from './cards';
import type {
  ActionLogEntry,
  CardInstance,
  CardTypeId,
  DefenseCardId,
  DefenseCardInstance,
  FieldZone,
  GameState,
  LastClash,
  LastRollEvent,
  OffenseCardId,
  OffenseCardInstance,
  PlayerAction,
  PlayerIndex,
  PublicPlayerView,
  RelativeZone,
} from './types';

export type Rng = () => number;

export function shuffle<T>(items: T[], rng: Rng = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function rollD6(rng: Rng = Math.random): number {
  return Math.floor(rng() * 6) + 1;
}

export function otherPlayer(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}

export function toRelZone(zone: FieldZone, attacker: PlayerIndex): RelativeZone {
  return (attacker === 0 ? zone : 3 - zone) as RelativeZone;
}

export function fromRelZone(relZone: RelativeZone, attacker: PlayerIndex): FieldZone {
  return (attacker === 0 ? relZone : 3 - relZone) as FieldZone;
}

/** Player expected to act in the current phase, or null when the match is over. */
export function getActingPlayer(
  state: Pick<GameState, 'phase' | 'attacker' | 'defender'>,
): PlayerIndex | null {
  switch (state.phase) {
    case 'PULL_ROLL':
    case 'PULL_6_CHOICE':
    case 'DEFENSE_PLAY':
      return state.defender;
    case 'PULL_6_CATCH_ROLL':
    case 'OFFENSE_PLAY':
    case 'OFFENSE_ROLL':
      return state.attacker;
    case 'GAME_OVER':
      return null;
  }
}

/** Relative zone where a throw lands if it is completed. */
export function getTargetRelZone(
  cardId: OffenseCardId,
  currentRelZone: RelativeZone,
): RelativeZone {
  return OFFENSE_CARDS[cardId].advance === 'end_zone'
    ? 3
    : (Math.min(3, currentRelZone + 1) as RelativeZone);
}

/** Skill + defense coefficients of a clash and the resulting minimum die roll. */
export function getClashDifficulty(
  offenseId: OffenseCardId,
  defenseId: DefenseCardId,
  relZone: RelativeZone,
): { sc: number; dc: number; needed: number } {
  const defDef = DEFENSE_CARDS[defenseId];
  const sc = getOffenseSkillCoefficient(offenseId, relZone);
  const dc = defDef.effectiveAgainst.includes(offenseId) ? (defDef.dc ?? 0) : 0;
  return { sc, dc, needed: sc + dc };
}

/** While trapped on the sideline only Break throws are allowed. */
export function isOffenseCardPlayable(cardId: OffenseCardId, trapped: boolean): boolean {
  return !trapped || OFFENSE_CARDS[cardId].isBreakMark;
}

/** Against a Free Throw only Layout D and Travel are allowed. */
export function isDefenseCardPlayable(
  cardId: DefenseCardId,
  isFreeThrowClash: boolean,
): boolean {
  return !isFreeThrowClash || cardId === 'layout_d' || cardId === 'travel';
}

function drawFromSeparateDeck<T extends CardTypeId>(
  deck: CardInstance<T>[],
  discard: CardInstance<T>[],
  rng: Rng,
): { card: CardInstance<T> | null; deck: CardInstance<T>[]; discard: CardInstance<T>[] } {
  let currentDeck = [...deck];
  let currentDiscard = [...discard];

  if (currentDeck.length === 0 && currentDiscard.length > 0) {
    currentDeck = shuffle(currentDiscard, rng);
    currentDiscard = [];
  }

  if (currentDeck.length === 0) {
    return { card: null, deck: currentDeck, discard: currentDiscard };
  }

  const card = currentDeck[0];
  return {
    card,
    deck: currentDeck.slice(1),
    discard: currentDiscard,
  };
}

function drawMany<T extends CardTypeId>(
  hand: CardInstance<T>[],
  targetCount: number,
  deck: CardInstance<T>[],
  discard: CardInstance<T>[],
  rng: Rng,
): { hand: CardInstance<T>[]; deck: CardInstance<T>[]; discard: CardInstance<T>[] } {
  let currentHand = [...hand];
  let currentDeck = [...deck];
  let currentDiscard = [...discard];

  while (currentHand.length < targetCount) {
    const res = drawFromSeparateDeck(currentDeck, currentDiscard, rng);
    if (!res.card) break;
    currentHand.push(res.card);
    currentDeck = res.deck;
    currentDiscard = res.discard;
  }

  return { hand: currentHand, deck: currentDeck, discard: currentDiscard };
}

function appendLog(
  state: GameState,
  type: ActionLogEntry['type'],
  text: string,
): GameState {
  const entry: ActionLogEntry = {
    id: state.nextLogId,
    pointNumber: state.pointNumber,
    type,
    text,
  };
  return {
    ...state,
    nextLogId: state.nextLogId + 1,
    log: [entry, ...state.log].slice(0, 60),
  };
}

export interface CreateGameOptions {
  scoreLimit?: number;
  startingAttacker?: PlayerIndex;
  rng?: Rng;
}

export function createInitialGameState(options: CreateGameOptions = {}): GameState {
  const rng = options.rng ?? Math.random;
  const scoreLimit = options.scoreLimit ?? 7;
  const startingAttacker: PlayerIndex =
    options.startingAttacker ?? (rng() < 0.5 ? 0 : 1);
  const startingDefender = otherPlayer(startingAttacker);

  let offenseDeck = shuffle(buildOffenseDeck(), rng);
  let defenseDeck = shuffle(buildDefenseDeck(), rng);

  const p0Off = offenseDeck.slice(0, 5);
  const p1Off = offenseDeck.slice(5, 10);
  offenseDeck = offenseDeck.slice(10);

  const p0Def = defenseDeck.slice(0, 5);
  const p1Def = defenseDeck.slice(5, 10);
  defenseDeck = defenseDeck.slice(10);

  const startZone = fromRelZone(0, startingAttacker);
  const initial: GameState = {
    scoreLimit,
    scores: [0, 0],
    pointNumber: 1,
    attacker: startingAttacker,
    defender: startingDefender,
    discZone: startZone,
    prevDiscZone: startZone,
    trapped: false,
    trapStallCount: 0,
    freeThrowActive: false,
    phase: 'PULL_ROLL',
    offenseDeck,
    offenseDiscard: [],
    defenseDeck,
    defenseDiscard: [],
    hands: [
      { offense: p0Off, defense: p0Def },
      { offense: p1Off, defense: p1Def },
    ],
    pendingOffenseCard: null,
    pendingDefenseCard: null,
    pendingNeededRoll: null,
    isFreeThrowClash: false,
    lastPullRoll: null,
    lastResolution: {
      title: 'Inizio partita',
      detail: `Si gioca a ${scoreLimit}. La difesa esegue il Pull iniziale.`,
      outcome: 'info',
    },
    lastRollEvent: null,
    lastClash: null,
    eventSeq: 0,
    winner: null,
    log: [],
    nextLogId: 1,
  };

  return appendLog(
    initial,
    'pull',
    `Punto 1 — Squadra ${startingAttacker + 1} riceve il Pull iniziale.`,
  );
}

export function getPlayableOffenseCardUids(state: GameState): string[] {
  if (state.phase !== 'OFFENSE_PLAY') return [];
  return state.hands[state.attacker].offense
    .filter((c) => isOffenseCardPlayable(c.typeId, state.trapped))
    .map((c) => c.uid);
}

export function getPlayableDefenseCardUids(state: GameState): string[] {
  if (state.phase !== 'DEFENSE_PLAY') return [];
  return state.hands[state.defender].defense
    .filter((c) => isDefenseCardPlayable(c.typeId, state.isFreeThrowClash))
    .map((c) => c.uid);
}

function zoneLabelForAttacker(relZone: RelativeZone): string {
  switch (relZone) {
    case 0:
      return 'propria End Zone';
    case 1:
      return 'propria metà campo';
    case 2:
      return 'metà campo difensiva';
    case 3:
      return 'End Zone avversaria';
  }
}

function makeRollEvent(
  state: GameState,
  event: Omit<LastRollEvent, 'seq'>,
): { eventSeq: number; lastRollEvent: LastRollEvent } {
  const seq = state.eventSeq + 1;
  return {
    eventSeq: seq,
    lastRollEvent: { ...event, seq },
  };
}

function makeClashRecord(
  state: GameState,
  clash: Omit<LastClash, 'seq'>,
): { eventSeq: number; lastClash: LastClash } {
  const seq = state.eventSeq + 1;
  return {
    eventSeq: seq,
    lastClash: { ...clash, seq },
  };
}

function computeClashCoefficients(
  offCardId: OffenseCardId,
  defCardId: DefenseCardId | null,
  relZone: RelativeZone,
): { sc: number; dc: number } {
  if (!defCardId) return { sc: getOffenseSkillCoefficient(offCardId, relZone), dc: 0 };
  const { sc, dc } = getClashDifficulty(offCardId, defCardId, relZone);
  return { sc, dc };
}

/**
 * Checks if an attacker entering OFFENSE_PLAY while trapped actually has a Break-Mark card.
 * Handles First Stall and Second Stall (double stall) per rule 6a.
 */
function resolveTrapState(inputState: GameState): GameState {
  let state = inputState;
  if (state.phase !== 'OFFENSE_PLAY' || !state.trapped) {
    return state;
  }

  const hasBreak = state.hands[state.attacker].offense.some(
    (c) => OFFENSE_CARDS[c.typeId].isBreakMark,
  );
  if (hasBreak) {
    return state;
  }

  // No break-mark card in hand while trapped -> Stall!
  if (state.trapStallCount === 0) {
    const oldAttacker = state.attacker;
    const oldRelZone = toRelZone(state.discZone, oldAttacker);
    const newAttacker = state.defender;
    const newDefender = oldAttacker;
    // Rule 6a: if thrower was in own end zone, game continues from what was offense half
    const nextZone =
      oldRelZone === 0 ? fromRelZone(1, oldAttacker) : state.discZone;

    state = {
      ...state,
      attacker: newAttacker,
      defender: newDefender,
      prevDiscZone: state.discZone,
      discZone: nextZone,
      trapped: true,
      trapStallCount: 1,
      freeThrowActive: false,
      phase: 'OFFENSE_PLAY',
      lastResolution: {
        title: 'Stall sulla Sideline Trap!',
        detail: `Squadra ${oldAttacker + 1} non ha carte Break: turnover! Squadra ${newAttacker + 1} riparte intrappolata nella ${zoneLabelForAttacker(toRelZone(nextZone, newAttacker))}.`,
        outcome: 'turnover',
      },
    };
    state = appendLog(
      state,
      'turnover',
      `Stall su Sideline Trap: Squadra ${oldAttacker + 1} senza Break → turnover (Squadra ${newAttacker + 1} intrappolata).`,
    );

    // Check if the new attacker ALSO has no break-mark card -> Second Stall
    return resolveTrapState(state);
  }

  // Second Stall: possession returns to first offense player (current defender),
  // disc placed at center (trapped = false), one zone back from where the stalls occurred.
  const firstOffensePlayer = state.defender;
  const newDefender = state.attacker;
  const relInOrigCoords = toRelZone(state.discZone, firstOffensePlayer);
  const backedRelZone = Math.max(0, relInOrigCoords - 1) as RelativeZone;
  const backedZone = fromRelZone(backedRelZone, firstOffensePlayer);

  state = {
    ...state,
    attacker: firstOffensePlayer,
    defender: newDefender,
    prevDiscZone: state.discZone,
    discZone: backedZone,
    trapped: false,
    trapStallCount: 0,
    freeThrowActive: false,
    phase: 'OFFENSE_PLAY',
    lastResolution: {
      title: 'Doppio Stall — Reset al centro',
      detail: `Anche Squadra ${newDefender + 1} non ha carte Break! Il disco torna al centro alla Squadra ${firstOffensePlayer + 1} una zona indietro (${zoneLabelForAttacker(backedRelZone)}).`,
      outcome: 'turnover',
    },
  };
  return appendLog(
    state,
    'rule',
    `Doppio Stall sulla Trap: Squadra ${firstOffensePlayer + 1} riprende il disco al centro nella ${zoneLabelForAttacker(backedRelZone)}.`,
  );
}

function handleScore(
  inputState: GameState,
  scoringPlayer: PlayerIndex,
  offCardId: OffenseCardInstance['typeId'],
  defCardId: DefenseCardInstance['typeId'] | null,
  rng: Rng,
  roll?: number,
  needed?: number,
  offCardUid?: string,
  defCardUid?: string | null,
): GameState {
  const newScores: [number, number] = [...inputState.scores] as [number, number];
  newScores[scoringPlayer] += 1;

  const offName = OFFENSE_CARDS[offCardId].name;
  const relZone = toRelZone(inputState.discZone, scoringPlayer);
  const { sc, dc } = computeClashCoefficients(offCardId, defCardId, relZone);
  const clashInfo = makeClashRecord(inputState, {
    attacker: scoringPlayer,
    defender: otherPlayer(scoringPlayer),
    offenseCard: offCardId,
    defenseCard: defCardId,
    offenseUid: offCardUid,
    defenseUid: defCardUid ?? null,
    sc,
    dc,
    needed: needed ?? null,
    roll: roll ?? null,
    outcome: 'score',
    badge: 'META!',
    detail: `Completato ${offName} in End Zone! Punteggio: ${newScores[0]} - ${newScores[1]}.`,
  });

  const scoreZone = fromRelZone(3, scoringPlayer);
  let state: GameState = {
    ...inputState,
    ...clashInfo,
    prevDiscZone: inputState.discZone,
    discZone: scoreZone,
    scores: newScores,
    pendingOffenseCard: null,
    pendingDefenseCard: null,
    pendingNeededRoll: null,
    isFreeThrowClash: false,
    trapped: false,
    trapStallCount: 0,
    freeThrowActive: false,
    lastResolution: {
      title: `META! Punto per Squadra ${scoringPlayer + 1}!`,
      detail: `Completato ${offName} in End Zone! Punteggio: ${newScores[0]} - ${newScores[1]}.`,
      outcome: 'score',
      offenseCard: offCardId,
      defenseCard: defCardId,
      roll,
      needed,
    },
  };

  state = appendLog(
    state,
    'score',
    `META Squadra ${scoringPlayer + 1} con ${offName}! (${newScores[0]} - ${newScores[1]})`,
  );

  if (newScores[scoringPlayer] >= state.scoreLimit) {
    return {
      ...state,
      phase: 'GAME_OVER',
      winner: scoringPlayer,
    };
  }

  // Rule 5: Replenish both hands to 5 cards ONLY after a point is scored.
  // The player who scored picks first from both decks.
  const first = scoringPlayer;
  const second = otherPlayer(scoringPlayer);

  let offenseDeck = [...state.offenseDeck];
  let offenseDiscard = [...state.offenseDiscard];
  let defenseDeck = [...state.defenseDeck];
  let defenseDiscard = [...state.defenseDiscard];

  const hands: [GameState['hands'][0], GameState['hands'][1]] = [
    { offense: [...state.hands[0].offense], defense: [...state.hands[0].defense] },
    { offense: [...state.hands[1].offense], defense: [...state.hands[1].defense] },
  ];

  for (const player of [first, second]) {
    const offRes = drawMany(hands[player].offense, 5, offenseDeck, offenseDiscard, rng);
    hands[player].offense = offRes.hand;
    offenseDeck = offRes.deck;
    offenseDiscard = offRes.discard;

    const defRes = drawMany(hands[player].defense, 5, defenseDeck, defenseDiscard, rng);
    hands[player].defense = defRes.hand;
    defenseDeck = defRes.deck;
    defenseDiscard = defRes.discard;
  }

  // Scoring team pulls on the next point
  const nextDefender = scoringPlayer;
  const nextAttacker = otherPlayer(scoringPlayer);
  const nextPoint = state.pointNumber + 1;

  const nextStartZone = fromRelZone(0, nextAttacker);
  state = {
    ...state,
    pointNumber: nextPoint,
    attacker: nextAttacker,
    defender: nextDefender,
    prevDiscZone: state.discZone,
    discZone: nextStartZone,
    phase: 'PULL_ROLL',
    lastPullRoll: null,
    offenseDeck,
    offenseDiscard,
    defenseDeck,
    defenseDiscard,
    hands,
  };

  return appendLog(
    state,
    'pull',
    `Punto ${nextPoint} — Squadra ${nextDefender + 1} al Pull, Squadra ${nextAttacker + 1} riceve.`,
  );
}

function handleTurnover(
  inputState: GameState,
  newZone: FieldZone,
  preserveTrap: boolean,
  title: string,
  detail: string,
  offCardId?: OffenseCardInstance['typeId'],
  defCardId?: DefenseCardInstance['typeId'] | null,
  roll?: number,
  needed?: number,
  badge = 'TURNOVER!',
  offCardUid?: string,
  defCardUid?: string | null,
): GameState {
  const newAttacker = inputState.defender;
  const newDefender = inputState.attacker;

  let clashUpdate: { eventSeq: number; lastClash: LastClash | null } = {
    eventSeq: inputState.eventSeq,
    lastClash: inputState.lastClash,
  };

  if (offCardId) {
    const relZone = toRelZone(inputState.discZone, inputState.attacker);
    const { sc, dc } = computeClashCoefficients(offCardId, defCardId ?? null, relZone);
    clashUpdate = makeClashRecord(inputState, {
      attacker: inputState.attacker,
      defender: inputState.defender,
      offenseCard: offCardId,
      defenseCard: defCardId ?? null,
      offenseUid: offCardUid,
      defenseUid: defCardUid ?? null,
      sc,
      dc,
      needed: needed ?? null,
      roll: roll ?? null,
      outcome: 'turnover',
      badge,
      detail,
    });
  }

  let state: GameState = {
    ...inputState,
    ...clashUpdate,
    attacker: newAttacker,
    defender: newDefender,
    prevDiscZone: inputState.discZone,
    discZone: newZone,
    trapped: preserveTrap,
    trapStallCount: 0,
    freeThrowActive: false,
    phase: 'OFFENSE_PLAY',
    pendingOffenseCard: null,
    pendingDefenseCard: null,
    pendingNeededRoll: null,
    isFreeThrowClash: false,
    lastResolution: {
      title,
      detail,
      outcome: 'turnover',
      offenseCard: offCardId,
      defenseCard: defCardId,
      roll,
      needed,
    },
  };

  state = appendLog(state, 'turnover', `${title}: ${detail}`);
  return resolveTrapState(state);
}

function discardPendingCards(
  state: GameState,
  extraOff?: OffenseCardInstance | null,
  extraDef?: DefenseCardInstance | null,
): GameState {
  const off = extraOff ?? state.pendingOffenseCard;
  const def = extraDef ?? state.pendingDefenseCard;
  return {
    ...state,
    offenseDiscard: off ? [...state.offenseDiscard, off] : state.offenseDiscard,
    defenseDiscard: def ? [...state.defenseDiscard, def] : state.defenseDiscard,
    pendingOffenseCard: null,
    pendingDefenseCard: null,
    pendingNeededRoll: null,
    isFreeThrowClash: false,
  };
}

function resolveCompletedThrow(
  inputState: GameState,
  offCard: OffenseCardInstance,
  defCard: DefenseCardInstance | null,
  rng: Rng,
  roll?: number,
  needed?: number,
): GameState {
  const offDef = OFFENSE_CARDS[offCard.typeId];
  const currentRel = toRelZone(inputState.discZone, inputState.attacker);
  const targetRel = getTargetRelZone(offCard.typeId, currentRel);

  let state = discardPendingCards(inputState, offCard, defCard);

  if (targetRel === 3) {
    return handleScore(
      state,
      state.attacker,
      offCard.typeId,
      defCard?.typeId ?? null,
      rng,
      roll,
      needed,
      offCard.uid,
      defCard?.uid ?? null,
    );
  }

  const targetZone = fromRelZone(targetRel, state.attacker);
  const trapApplies =
    defCard?.typeId === 'sideline_trap' &&
    !offDef.isBreakMark &&
    !offDef.isHuck &&
    !state.trapped;

  const grantsFreeThrow =
    offCard.typeId === 'break_backhand' || offCard.typeId === 'break_forehand';

  const rollNote =
    roll !== undefined && needed !== undefined
      ? ` (tiro ${roll} su ${needed}+)`
      : ' (automatico)';

  const detail = trapApplies
    ? `${offDef.name} completato${rollNote}, ma la difesa chiude la Sideline Trap! Prossimo lancio solo Break.`
    : grantsFreeThrow
      ? `${offDef.name} completato${rollNote}! Avanzato nella ${zoneLabelForAttacker(targetRel)} con Free Throw attivo.`
      : `${offDef.name} completato${rollNote}! Disco avanzato nella ${zoneLabelForAttacker(targetRel)}.`;

  const { sc, dc } = computeClashCoefficients(
    offCard.typeId,
    defCard?.typeId ?? null,
    currentRel,
  );
  const clashInfo = makeClashRecord(state, {
    attacker: state.attacker,
    defender: state.defender,
    offenseCard: offCard.typeId,
    defenseCard: defCard?.typeId ?? null,
    offenseUid: offCard.uid,
    defenseUid: defCard?.uid ?? null,
    sc,
    dc,
    needed: needed ?? null,
    roll: roll ?? null,
    outcome: 'complete',
    badge: trapApplies ? 'SIDELINE TRAP!' : grantsFreeThrow ? 'FREE THROW!' : 'COMPLETO!',
    detail,
  });

  state = {
    ...state,
    ...clashInfo,
    prevDiscZone: state.discZone,
    discZone: targetZone,
    trapped: trapApplies,
    trapStallCount: 0,
    freeThrowActive: trapApplies ? false : grantsFreeThrow,
    phase: 'OFFENSE_PLAY',
    lastResolution: {
      title: `${offDef.name} completo!`,
      detail,
      outcome: 'complete',
      offenseCard: offCard.typeId,
      defenseCard: defCard?.typeId ?? null,
      roll,
      needed,
    },
  };

  state = appendLog(state, 'throw', detail);
  return resolveTrapState(state);
}

export function applyAction(
  inputState: GameState,
  action: PlayerAction,
  rng: Rng = Math.random,
): GameState {
  if (inputState.phase === 'GAME_OVER') {
    throw new Error('La partita è terminata.');
  }

  switch (action.type) {
    case 'ROLL_PULL': {
      if (inputState.phase !== 'PULL_ROLL') {
        throw new Error('Non è il momento di eseguire il Pull.');
      }
      if (action.player !== inputState.defender) {
        throw new Error('Solo la difesa può eseguire il Pull.');
      }

      const roll = rollD6(rng);
      const rollUpdate = makeRollEvent(inputState, {
        kind: 'pull',
        roller: inputState.defender,
        value: roll,
        label: roll === 6 ? 'Pull perfetto (6)!' : `Pull: ${roll}`,
      });

      if (roll === 6) {
        let s: GameState = {
          ...inputState,
          ...rollUpdate,
          lastClash: null,
          phase: 'PULL_6_CHOICE',
          lastPullRoll: roll,
          lastResolution: {
            title: 'Pull da 6!',
            detail:
              'La difesa ha lanciato un Pull perfetto! Scegli Opzione A (Trap in End Zone) oppure Opzione B (forza il test di ricezione).',
            outcome: 'pull',
            roll,
          },
        };
        return appendLog(s, 'pull', `Pull: uscito 6! La difesa sceglie Opzione A o B.`);
      }

      let startRel: RelativeZone = 0;
      if (roll === 1) startRel = 2;
      else if (roll === 2) startRel = 1;
      else startRel = 0;

      const startZone = fromRelZone(startRel, inputState.attacker);
      let s: GameState = {
        ...inputState,
        ...rollUpdate,
        lastClash: null,
        prevDiscZone: inputState.discZone,
        discZone: startZone,
        trapped: false,
        trapStallCount: 0,
        freeThrowActive: false,
        phase: 'OFFENSE_PLAY',
        lastPullRoll: roll,
        lastResolution: {
          title: `Pull: uscito ${roll}`,
          detail: `Squadra ${inputState.attacker + 1} inizia nella ${zoneLabelForAttacker(startRel)}.`,
          outcome: 'pull',
          roll,
        },
      };
      return appendLog(
        s,
        'pull',
        `Pull (${roll}): Squadra ${inputState.attacker + 1} parte dalla ${zoneLabelForAttacker(startRel)}.`,
      );
    }

    case 'CHOOSE_PULL_6': {
      if (inputState.phase !== 'PULL_6_CHOICE') {
        throw new Error('Non è il momento di scegliere sul Pull da 6.');
      }
      if (action.player !== inputState.defender) {
        throw new Error('Solo la difesa sceglie sul Pull da 6.');
      }

      if (action.choice === 'TRAP_IN_ENDZONE') {
        const ezZone = fromRelZone(0, inputState.attacker);
        let s: GameState = {
          ...inputState,
          prevDiscZone: inputState.discZone,
          discZone: ezZone,
          trapped: true,
          trapStallCount: 0,
          freeThrowActive: false,
          phase: 'OFFENSE_PLAY',
          lastResolution: {
            title: 'Pull Opzione A — Trap in End Zone',
            detail: `Squadra ${inputState.attacker + 1} inizia nella propria End Zone intrappolata sulla sideline!`,
            outcome: 'pull',
            roll: 6,
          },
        };
        s = appendLog(
          s,
          'pull',
          `Pull (6 - Opzione A): Squadra ${inputState.attacker + 1} parte intrappolata in End Zone.`,
        );
        return resolveTrapState(s);
      }

      // Opzione B: l'attaccante deve tirare per prendere il Pull
      let s: GameState = {
        ...inputState,
        phase: 'PULL_6_CATCH_ROLL',
        lastResolution: {
          title: 'Pull Opzione B — Ricezione sotto pressione',
          detail: `Squadra ${inputState.attacker + 1} deve tirare il dado: con 1 o 2 droppa il Pull (Turnover)!`,
          outcome: 'pull',
          roll: 6,
        },
      };
      return appendLog(
        s,
        'pull',
        `Pull (6 - Opzione B): Squadra ${inputState.attacker + 1} tira per non droppare il Pull.`,
      );
    }

    case 'ROLL_PULL_CATCH': {
      if (inputState.phase !== 'PULL_6_CATCH_ROLL') {
        throw new Error('Non è il momento di tirare per la ricezione del Pull.');
      }
      if (action.player !== inputState.attacker) {
        throw new Error('Solo l’attacco tira per la ricezione del Pull.');
      }

      const roll = rollD6(rng);
      const rollUpdate = makeRollEvent(inputState, {
        kind: 'pull_catch',
        roller: inputState.attacker,
        value: roll,
        needed: 3,
        success: roll >= 3,
        label: roll <= 2 ? `Pull droppato (${roll})` : `Pull ricevuto (${roll})`,
      });
      if (roll <= 2) {
        // Turnover at the center of what was the offense half (relZone 1 of receiver)
        const dropZone = fromRelZone(1, inputState.attacker);
        return handleTurnover(
          { ...inputState, ...rollUpdate },
          dropZone,
          false,
          `Pull droppato! (${roll})`,
          `Squadra ${inputState.attacker + 1} lascia cadere il Pull (dado ${roll}). Squadra ${inputState.defender + 1} attacca dalla metà campo difensiva!`,
          undefined,
          undefined,
          roll,
          3,
          'PULL DROPPATO!',
        );
      }

      const ezZone = fromRelZone(0, inputState.attacker);
      const s: GameState = {
        ...inputState,
        ...rollUpdate,
        prevDiscZone: inputState.discZone,
        discZone: ezZone,
        trapped: false,
        trapStallCount: 0,
        freeThrowActive: false,
        phase: 'OFFENSE_PLAY',
        lastResolution: {
          title: `Pull ricevuto! (${roll})`,
          detail: `Squadra ${inputState.attacker + 1} controlla il disco al centro della propria End Zone.`,
          outcome: 'pull',
          roll,
          needed: 3,
        },
      };
      return appendLog(
        s,
        'pull',
        `Ricezione Pull (${roll}): presa sicura, attacco al centro della propria End Zone.`,
      );
    }

    case 'PLAY_OFFENSE_CARD': {
      if (inputState.phase !== 'OFFENSE_PLAY') {
        throw new Error('Non è la fase di attacco.');
      }
      if (action.player !== inputState.attacker) {
        throw new Error('Solo chi è in attacco può giocare una carta attacco.');
      }

      const hand = inputState.hands[inputState.attacker].offense;
      const cardIndex = hand.findIndex((c) => c.uid === action.cardUid);
      if (cardIndex === -1) {
        throw new Error('Carta attacco non trovata in mano.');
      }

      const card = hand[cardIndex];
      const def = OFFENSE_CARDS[card.typeId];
      if (!isOffenseCardPlayable(card.typeId, inputState.trapped)) {
        throw new Error('Sei in Sideline Trap: puoi giocare solo una carta Break!');
      }

      let remainingHand = hand.filter((c) => c.uid !== card.uid);
      let offenseDeck = inputState.offenseDeck;
      let offenseDiscard = inputState.offenseDiscard;

      // Rule 5: during a point, each time a hand is reduced to 2 cards, draw 1 card
      if (remainingHand.length === 2) {
        const res = drawFromSeparateDeck(offenseDeck, offenseDiscard, rng);
        if (res.card) {
          remainingHand = [...remainingHand, res.card];
          offenseDeck = res.deck;
          offenseDiscard = res.discard;
        }
      }

      const hands: [GameState['hands'][0], GameState['hands'][1]] = [
        { ...inputState.hands[0] },
        { ...inputState.hands[1] },
      ];
      hands[inputState.attacker] = {
        ...hands[inputState.attacker],
        offense: remainingHand,
      };

      // Free Throw applies to next throw EXCEPT huck / break_huck
      const isFreeThrowClash = inputState.freeThrowActive && !def.isHuck;

      const s: GameState = {
        ...inputState,
        hands,
        offenseDeck,
        offenseDiscard,
        pendingOffenseCard: card,
        pendingDefenseCard: null,
        pendingNeededRoll: null,
        lastClash: null,
        isFreeThrowClash,
        phase: 'DEFENSE_PLAY',
        lastResolution: {
          title: `Attacco gioca ${def.name}`,
          detail: isFreeThrowClash
            ? 'Free Throw attivo! La difesa può rispondere solo con Layout D, Travel oppure passare.'
            : `In attesa della risposta difensiva contro ${def.name}.`,
          outcome: 'info',
          offenseCard: card.typeId,
        },
      };

      return appendLog(
        s,
        'throw',
        `Squadra ${inputState.attacker + 1} gioca ${def.name}${isFreeThrowClash ? ' (Free Throw!)' : ''}.`,
      );
    }

    case 'PASS_FREE_THROW': {
      if (inputState.phase !== 'DEFENSE_PLAY') {
        throw new Error('Non è la fase di difesa.');
      }
      if (action.player !== inputState.defender) {
        throw new Error('Solo la difesa può passare su un Free Throw.');
      }
      if (!inputState.isFreeThrowClash || !inputState.pendingOffenseCard) {
        throw new Error('Non puoi passare: la difesa è obbligata a giocare una carta fuori dal Free Throw.');
      }

      return resolveCompletedThrow(
        inputState,
        inputState.pendingOffenseCard,
        null,
        rng,
      );
    }

    case 'PLAY_DEFENSE_CARD': {
      if (inputState.phase !== 'DEFENSE_PLAY') {
        throw new Error('Non è la fase di difesa.');
      }
      if (action.player !== inputState.defender) {
        throw new Error('Solo la difesa può giocare una carta difesa.');
      }
      if (!inputState.pendingOffenseCard) {
        throw new Error('Manca la carta di attacco da contrastare.');
      }

      const offCard = inputState.pendingOffenseCard;
      const offDef = OFFENSE_CARDS[offCard.typeId];
      const defHand = inputState.hands[inputState.defender].defense;
      const defCard = defHand.find((c) => c.uid === action.cardUid);
      if (!defCard) {
        throw new Error('Carta difesa non trovata in mano.');
      }

      if (!isDefenseCardPlayable(defCard.typeId, inputState.isFreeThrowClash)) {
        throw new Error('Contro un Free Throw puoi giocare solo Layout D o Travel!');
      }

      let remainingDefHand = defHand.filter((c) => c.uid !== defCard.uid);
      let defenseDeck = inputState.defenseDeck;
      let defenseDiscard = inputState.defenseDiscard;

      if (remainingDefHand.length === 2) {
        const res = drawFromSeparateDeck(defenseDeck, defenseDiscard, rng);
        if (res.card) {
          remainingDefHand = [...remainingDefHand, res.card];
          defenseDeck = res.deck;
          defenseDiscard = res.discard;
        }
      }

      const hands: [GameState['hands'][0], GameState['hands'][1]] = [
        { ...inputState.hands[0] },
        { ...inputState.hands[1] },
      ];
      hands[inputState.defender] = {
        ...hands[inputState.defender],
        defense: remainingDefHand,
      };

      let state: GameState = {
        ...inputState,
        hands,
        defenseDeck,
        defenseDiscard,
        pendingDefenseCard: defCard,
      };

      const defDef = DEFENSE_CARDS[defCard.typeId];

      // 1. Travel: neutralises any offense card (including Free Throw and Break)
      if (defCard.typeId === 'travel') {
        const relZone = toRelZone(state.discZone, state.attacker);
        const { sc, dc } = computeClashCoefficients(offCard.typeId, defCard.typeId, relZone);
        const detail = `Travel annulla ${offDef.name} senza tiro di dado. L’attacco resta fermo nella stessa posizione e deve giocare un’altra carta.`;
        const clashInfo = makeClashRecord(state, {
          attacker: state.attacker,
          defender: state.defender,
          offenseCard: offCard.typeId,
          defenseCard: defCard.typeId,
          offenseUid: offCard.uid,
          defenseUid: defCard.uid,
          sc,
          dc,
          needed: null,
          roll: null,
          outcome: 'cancelled',
          badge: 'TRAVEL!',
          detail,
        });
        state = discardPendingCards(state, offCard, defCard);
        state = {
          ...state,
          ...clashInfo,
          freeThrowActive: false,
          phase: 'OFFENSE_PLAY',
          lastResolution: {
            title: 'Chiamato Travel!',
            detail,
            outcome: 'cancelled',
            offenseCard: offCard.typeId,
            defenseCard: defCard.typeId,
          },
        };
        state = appendLog(
          state,
          'defense',
          `Travel! Annullato ${offDef.name}, disco fermo.`,
        );
        return resolveTrapState(state);
      }

      // 2. Layout D: automatic interception in the target zone (works on Free Throw too)
      if (defCard.typeId === 'layout_d') {
        const currentRel = toRelZone(state.discZone, state.attacker);
        const targetRel = getTargetRelZone(offCard.typeId, currentRel);
        const turnoverZone = fromRelZone(targetRel, state.attacker);
        state = discardPendingCards(state, offCard, defCard);
        return handleTurnover(
          state,
          turnoverZone,
          false,
          'Layout D — Intercetto!',
          `Difesa spettacolare in tuffo su ${offDef.name}! Turnover nella ${zoneLabelForAttacker(targetRel)}.`,
          offCard.typeId,
          defCard.typeId,
          undefined,
          undefined,
          'LAYOUT D!',
          offCard.uid,
          defCard.uid,
        );
      }

      // 3. Stall-Out: automatic turnover at thrower position (keeps trapped!)
      if (defCard.typeId === 'stall_out') {
        const currentRel = toRelZone(state.discZone, state.attacker);
        // Rule 6a: if thrower was in own end zone, game continues from what was offense half
        const turnoverZone =
          currentRel === 0
            ? fromRelZone(1, state.attacker)
            : state.discZone;
        const wasTrapped = state.trapped;
        state = discardPendingCards(state, offCard, defCard);
        return handleTurnover(
          state,
          turnoverZone,
          wasTrapped,
          'Stall-Out!',
          `Conteggio scaduto su ${offDef.name}! Turnover nella posizione del lanciatore${wasTrapped ? ' (il disco resta intrappolato!)' : ''}.`,
          offCard.typeId,
          defCard.typeId,
          undefined,
          undefined,
          'STALL-OUT!',
          offCard.uid,
          defCard.uid,
        );
      }

      // 4. Reset (ex Dump): cancels non-Break and non-Huck throws without roll
      if (defCard.typeId === 'reset' && !offDef.isBreakMark && !offDef.isHuck) {
        const relZone = toRelZone(state.discZone, state.attacker);
        const { sc, dc } = computeClashCoefficients(offCard.typeId, defCard.typeId, relZone);
        const detail = `La difesa forza uno scarico: ${offDef.name} è annullato senza tiro di dado. L’attacco deve giocare un’altra carta.`;
        const clashInfo = makeClashRecord(state, {
          attacker: state.attacker,
          defender: state.defender,
          offenseCard: offCard.typeId,
          defenseCard: defCard.typeId,
          offenseUid: offCard.uid,
          defenseUid: defCard.uid,
          sc,
          dc,
          needed: null,
          roll: null,
          outcome: 'cancelled',
          badge: 'RESET!',
          detail,
        });
        state = discardPendingCards(state, offCard, defCard);
        state = {
          ...state,
          ...clashInfo,
          freeThrowActive: false,
          phase: 'OFFENSE_PLAY',
          lastResolution: {
            title: 'Reset difensivo',
            detail,
            outcome: 'cancelled',
            offenseCard: offCard.typeId,
            defenseCard: defCard.typeId,
          },
        };
        state = appendLog(
          state,
          'defense',
          `Reset annulla ${offDef.name} (nessun dado).`,
        );
        return resolveTrapState(state);
      }

      // 5. Free Throw clash with no Layout D / Travel (actually blocked by validation above, safety fallback)
      if (state.isFreeThrowClash) {
        return resolveCompletedThrow(state, offCard, defCard, rng);
      }

      // 6. Standard resolution (or Reset vs Break/Huck, or Sideline Trap)
      const relZone = toRelZone(state.discZone, state.attacker);
      const { sc, dc, needed: neededRoll } = getClashDifficulty(
        offCard.typeId,
        defCard.typeId,
        relZone,
      );

      if (neededRoll === 0) {
        return resolveCompletedThrow(state, offCard, defCard, rng, 0, 0);
      }

      const clashState: GameState = {
        ...state,
        pendingNeededRoll: neededRoll,
        phase: 'OFFENSE_ROLL',
        lastResolution: {
          title: `${offDef.name} vs ${defDef.name}`,
          detail: `SC ${sc} + DC ${dc} = serve ${neededRoll}+ sul dado per completare il lancio.`,
          outcome: 'info',
          offenseCard: offCard.typeId,
          defenseCard: defCard.typeId,
          needed: neededRoll,
        },
      };

      return appendLog(
        clashState,
        'defense',
        `Squadra ${state.defender + 1} risponde con ${defDef.name} (serve ${neededRoll}+).`,
      );
    }

    case 'ROLL_OFFENSE_THROW': {
      if (inputState.phase !== 'OFFENSE_ROLL') {
        throw new Error('Non è il momento del tiro di dado per il lancio.');
      }
      if (action.player !== inputState.attacker) {
        throw new Error('Solo l’attaccante tira il dado per completare il lancio.');
      }
      if (
        !inputState.pendingOffenseCard ||
        inputState.pendingNeededRoll === null
      ) {
        throw new Error('Stato scontro incompleto.');
      }

      const roll = rollD6(rng);
      const needed = inputState.pendingNeededRoll;
      const offCard = inputState.pendingOffenseCard;
      const defCard = inputState.pendingDefenseCard;
      const offDef = OFFENSE_CARDS[offCard.typeId];
      const rollUpdate = makeRollEvent(inputState, {
        kind: 'throw',
        roller: inputState.attacker,
        value: roll,
        needed,
        success: roll >= needed,
        label:
          roll >= needed
            ? `${offDef.name}: uscito ${roll} (serve ${needed}+)`
            : roll === 1
              ? `Handblock! Dado 1 (serve ${needed}+)`
              : `${offDef.name} fallito: dado ${roll} (serve ${needed}+)`,
      });

      if (roll >= needed) {
        return resolveCompletedThrow(
          { ...inputState, ...rollUpdate },
          offCard,
          defCard,
          rng,
          roll,
          needed,
        );
      }

      // Incomplete pass (turnover)
      const currentRel = toRelZone(inputState.discZone, inputState.attacker);
      const targetRel = getTargetRelZone(offCard.typeId, currentRel);

      const stateAfterDiscard = discardPendingCards(
        { ...inputState, ...rollUpdate },
        offCard,
        defCard,
      );

      if (roll === 1) {
        // Handblock: turnover in the thrower's zone (or offense half if thrower was in own end zone)
        // Rule 4.III.B: "if the thrower was trapped, his opponent has to start trapped"
        const turnoverZone =
          currentRel === 0
            ? fromRelZone(1, inputState.attacker)
            : inputState.discZone;
        return handleTurnover(
          stateAfterDiscard,
          turnoverZone,
          inputState.trapped,
          `Handblock! (Dado 1 su ${needed}+)`,
          `Lancio bloccato sulla marca! Turnover nella posizione del lanciatore${inputState.trapped ? ' (il disco resta intrappolato!)' : ''}.`,
          offCard.typeId,
          defCard?.typeId ?? null,
          roll,
          needed,
          'HANDBLOCK!',
          offCard.uid,
          defCard?.uid ?? null,
        );
      }

      // Roll 2..5 (< needed): failed catch in target zone
      const turnoverZone = fromRelZone(targetRel, inputState.attacker);
      return handleTurnover(
        stateAfterDiscard,
        turnoverZone,
        false,
        `Passaggio incompleto (Dado ${roll} su ${needed}+)`,
        `${offDef.name} non ricevuto! Turnover nella ${zoneLabelForAttacker(targetRel)}.`,
        offCard.typeId,
        defCard?.typeId ?? null,
        roll,
        needed,
        'INCOMPLETO!',
        offCard.uid,
        defCard?.uid ?? null,
      );
    }
  }
}

export function sanitizeStateForPlayer(
  state: GameState,
  playerIndex: PlayerIndex,
): PublicPlayerView {
  const opp = otherPlayer(playerIndex);
  return {
    scoreLimit: state.scoreLimit,
    scores: state.scores,
    pointNumber: state.pointNumber,
    attacker: state.attacker,
    defender: state.defender,
    discZone: state.discZone,
    prevDiscZone: state.prevDiscZone,
    trapped: state.trapped,
    trapStallCount: state.trapStallCount,
    freeThrowActive: state.freeThrowActive,
    phase: state.phase,
    offenseDeckCount: state.offenseDeck.length,
    offenseDiscardCount: state.offenseDiscard.length,
    offenseDiscard: [...state.offenseDiscard],
    defenseDeckCount: state.defenseDeck.length,
    defenseDiscardCount: state.defenseDiscard.length,
    defenseDiscard: [...state.defenseDiscard],
    myIndex: playerIndex,
    myHand: {
      offense: [...state.hands[playerIndex].offense],
      defense: [...state.hands[playerIndex].defense],
    },
    opponentOffenseCount: state.hands[opp].offense.length,
    opponentDefenseCount: state.hands[opp].defense.length,
    pendingOffenseCard: state.pendingOffenseCard,
    pendingDefenseCard: state.pendingDefenseCard,
    pendingNeededRoll: state.pendingNeededRoll,
    isFreeThrowClash: state.isFreeThrowClash,
    lastPullRoll: state.lastPullRoll,
    lastResolution: state.lastResolution,
    lastRollEvent: state.lastRollEvent,
    lastClash: state.lastClash,
    winner: state.winner,
    log: state.log,
  };
}
