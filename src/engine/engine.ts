import {
  DEFENSE_CARDS,
  OFFENSE_CARDS,
  buildDefenseDeck,
  buildOffenseDeck,
  dealSapuc,
  getOffenseSkillCoefficient,
  isSapuc,
} from './cards';
import { text, tr, type Text } from '../i18n';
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
  state: Pick<GameState, 'phase' | 'attacker' | 'defender' | 'flip'>,
): PlayerIndex | null {
  switch (state.phase) {
    case 'FLIP_CALL':
      return state.flip?.caller ?? null;
    case 'FLIP_CHOICE':
      return state.flip?.winner ?? null;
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
    currentDeck = dealSapuc(shuffle(currentDiscard, rng), rng);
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
  message: Text,
): GameState {
  const entry: ActionLogEntry = {
    id: state.nextLogId,
    pointNumber: state.pointNumber,
    type,
    text: message,
  };
  return {
    ...state,
    nextLogId: state.nextLogId + 1,
    log: [entry, ...state.log].slice(0, 60),
  };
}

export interface CreateGameOptions {
  scoreLimit?: number;
  /** Known already: no disc flip, straight to the pull */
  startingAttacker?: PlayerIndex;
  /** Who calls the disc flip, at random if not given */
  flipCaller?: PlayerIndex;
  rng?: Rng;
  /** To try the rare card: the first player finds it in the opening hand */
  startWithSapuc?: boolean;
}

export function createInitialGameState(options: CreateGameOptions = {}): GameState {
  const rng = options.rng ?? Math.random;
  const scoreLimit = options.scoreLimit ?? 7;
  const flip: GameState['flip'] =
    options.startingAttacker === undefined
      ? { caller: options.flipCaller ?? (rng() < 0.5 ? 0 : 1), call: null, up: null, winner: null }
      : undefined;
  // Only a placeholder until the discs have landed
  const startingAttacker: PlayerIndex = options.startingAttacker ?? 0;
  const startingDefender = otherPlayer(startingAttacker);

  let offenseDeck = dealSapuc(shuffle(buildOffenseDeck(), rng), rng);
  let defenseDeck = shuffle(buildDefenseDeck(), rng);

  if (options.startWithSapuc) {
    const at = offenseDeck.findIndex((card) => card.typeId === 'huck');
    const sapuc = dealSapuc([offenseDeck[at]], () => 1);
    offenseDeck = [...sapuc, ...offenseDeck.filter((_, i) => i !== at)];
  }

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
    phase: flip ? 'FLIP_CALL' : 'PULL_ROLL',
    ...(flip && { flip }),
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
      title: text('Inizio partita', 'Match start'),
      detail: flip
        ? text(`Si gioca a ${scoreLimit}. I due dischi decidono chi comincia.`, `First to ${scoreLimit}. Two discs decide who starts.`)
        : text(`Si gioca a ${scoreLimit}. La difesa esegue il Pull iniziale.`, `First to ${scoreLimit}. The defense throws the opening pull.`),
      outcome: 'info',
    },
    lastRollEvent: null,
    lastClash: null,
    eventSeq: 0,
    winner: null,
    log: [],
    nextLogId: 1,
  };

  if (flip) return initial;
  return appendLog(
    initial,
    'pull',
    text(`Punto 1 — Squadra ${startingAttacker + 1} riceve il Pull iniziale.`, `Point 1 — Team ${startingAttacker + 1} receives the opening pull.`),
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

function zoneLabelForAttacker(relZone: RelativeZone): Text {
  switch (relZone) {
    case 0:
      return text('propria End Zone', 'their own end zone');
    case 1:
      return text('propria metà campo', 'their own half');
    case 2:
      return text('metà campo difensiva', 'the opponent’s half');
    case 3:
      return text('End Zone avversaria', 'the opponent’s end zone');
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
        title: text('Stall sulla Sideline Trap!', 'Stall on the Sideline Trap!'),
        detail: text(`Squadra ${oldAttacker + 1} non ha carte Buco: turnover! Squadra ${newAttacker + 1} riparte intrappolata nella ${zoneLabelForAttacker(toRelZone(nextZone, newAttacker)).it}.`, `Team ${oldAttacker + 1} has no Break cards: turnover! Team ${newAttacker + 1} starts trapped in ${zoneLabelForAttacker(toRelZone(nextZone, newAttacker)).en}.`),
        outcome: 'turnover',
      },
    };
    state = appendLog(
      state,
      'turnover',
      text(`Stall su Sideline Trap: Squadra ${oldAttacker + 1} senza Buco → turnover (Squadra ${newAttacker + 1} intrappolata).`, `Stall on Sideline Trap: Team ${oldAttacker + 1} has no Break → turnover (Team ${newAttacker + 1} trapped).`),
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
      title: text('Doppio Stall — Reset al centro', 'Double stall — back to the middle'),
      detail: text(`Anche Squadra ${newDefender + 1} non ha carte Buco! Il disco torna al centro alla Squadra ${firstOffensePlayer + 1} una zona indietro (${zoneLabelForAttacker(backedRelZone).it}).`, `Team ${newDefender + 1} has no Break cards either! The disc goes back to Team ${firstOffensePlayer + 1} in the middle, one zone back (${zoneLabelForAttacker(backedRelZone).en}).`),
      outcome: 'turnover',
    },
  };
  return appendLog(
    state,
    'rule',
    text(`Doppio Stall sulla Trap: Squadra ${firstOffensePlayer + 1} riprende il disco al centro nella ${zoneLabelForAttacker(backedRelZone).it}.`, `Double stall on the Trap: Team ${firstOffensePlayer + 1} gets the disc back in the middle of ${zoneLabelForAttacker(backedRelZone).en}.`),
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

  const offDef = OFFENSE_CARDS[offCardId];
  const sapuc = isSapuc(offCardUid);
  const offName = sapuc ? 'Sapuc' : offDef.name;
  const offNameIt = sapuc ? 'Sapuc' : offDef.nameIt;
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
    badge: text('META!', 'GOAL!'),
    detail: text(`Completato ${offNameIt} in End Zone! Punteggio: ${newScores[0]} - ${newScores[1]}.`, `${offName} caught in the end zone! Score: ${newScores[0]} - ${newScores[1]}.`),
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
      title: text(`META! Punto per Squadra ${scoringPlayer + 1}!`, `GOAL! Point for Team ${scoringPlayer + 1}!`),
      detail: text(`Completato ${offNameIt} in End Zone! Punteggio: ${newScores[0]} - ${newScores[1]}.`, `${offName} caught in the end zone! Score: ${newScores[0]} - ${newScores[1]}.`),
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
    text(`META Squadra ${scoringPlayer + 1} con ${offName}! (${newScores[0]} - ${newScores[1]})`, `GOAL for Team ${scoringPlayer + 1} with ${offName}! (${newScores[0]} - ${newScores[1]})`),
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
    text(`Punto ${nextPoint} — Squadra ${nextDefender + 1} al Pull, Squadra ${nextAttacker + 1} riceve.`, `Point ${nextPoint} — Team ${nextDefender + 1} pulls, Team ${nextAttacker + 1} receives.`),
  );
}

function handleTurnover(
  inputState: GameState,
  newZone: FieldZone,
  preserveTrap: boolean,
  title: Text,
  detail: Text,
  offCardId?: OffenseCardInstance['typeId'],
  defCardId?: DefenseCardInstance['typeId'] | null,
  roll?: number,
  needed?: number,
  badge = text('TURNOVER!', 'TURNOVER!'),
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

  state = appendLog(state, 'turnover', text(`${title.it}: ${detail.it}`, `${title.en}: ${detail.en}`));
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
    roll && needed
      ? text(` (dado ${roll}, serviva ${needed} o più)`, ` (rolled ${roll}, needed ${needed} or more)`)
      : text(' (automatico)', ' (automatic)');

  const detail = trapApplies
    ? text(`${offDef.nameIt} completato${rollNote.it}, ma la difesa chiude Trappato linea! Prossimo lancio solo Buco.`, `${offDef.name} complete${rollNote.en}, but the defense sets the Sideline Trap! Next throw must be a Break.`)
    : grantsFreeThrow
      ? text(`${offDef.nameIt} completato${rollNote.it}! Avanzato nella ${zoneLabelForAttacker(targetRel).it} con Free Throw attivo.`, `${offDef.name} complete${rollNote.en}! Disc now in ${zoneLabelForAttacker(targetRel).en}, with a Free Throw.`)
      : text(`${offDef.nameIt} completato${rollNote.it}! Disco avanzato nella ${zoneLabelForAttacker(targetRel).it}.`, `${offDef.name} complete${rollNote.en}! Disc now in ${zoneLabelForAttacker(targetRel).en}.`);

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
    badge: trapApplies ? text('SIDELINE TRAP!', 'SIDELINE TRAP!') : grantsFreeThrow ? text('FREE THROW!', 'FREE THROW!') : text('COMPLETO!', 'COMPLETE!'),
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
      title: text(`${offDef.nameIt} completo!`, `${offDef.name} complete!`),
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
    throw new Error(tr('La partita è terminata.', 'The match is over.'));
  }

  switch (action.type) {
    case 'CALL_FLIP': {
      const { flip } = inputState;
      if (inputState.phase !== 'FLIP_CALL' || !flip) {
        throw new Error(tr('I dischi sono già stati lanciati.', 'The discs have already been flipped.'));
      }
      if (action.player !== flip.caller) {
        throw new Error(tr('Non tocca a te chiamare i dischi.', 'It isn’t your call.'));
      }
      const up: [boolean, boolean] = [rng() < 0.5, rng() < 0.5];
      const same = up[0] === up[1];
      const winner = (action.call === 'same') === same ? flip.caller : otherPlayer(flip.caller);
      const n = winner + 1;
      return appendLog(
        {
          ...inputState,
          phase: 'FLIP_CHOICE',
          flip: { ...flip, call: action.call, up, winner },
          lastResolution: {
            title: same ? text('Dischi uguali!', 'Same!') : text('Dischi diversi!', 'Different!'),
            detail: text(`Squadra ${n} sceglie se attaccare o difendere.`, `Team ${n} chooses to attack or defend.`),
            outcome: 'info',
          },
        },
        'rule',
        text(
          `Lancio dei dischi: Squadra ${flip.caller + 1} chiama ${action.call === 'same' ? 'uguali' : 'diversi'}, escono ${same ? 'uguali' : 'diversi'}. Sceglie Squadra ${n}.`,
          `Disc flip: Team ${flip.caller + 1} calls ${action.call}, they land ${same ? 'the same' : 'different'}. Team ${n} chooses.`,
        ),
      );
    }

    case 'CHOOSE_START': {
      const { flip } = inputState;
      if (inputState.phase !== 'FLIP_CHOICE' || !flip || flip.winner === null) {
        throw new Error(tr('Non è il momento di scegliere come cominciare.', 'It isn’t time to choose how to start.'));
      }
      if (action.player !== flip.winner) {
        throw new Error(tr('Sceglie chi ha vinto il lancio dei dischi.', 'The winner of the disc flip chooses.'));
      }
      const attacker = action.choice === 'attack' ? flip.winner : otherPlayer(flip.winner);
      const startZone = fromRelZone(0, attacker);
      const n = flip.winner + 1;
      return appendLog(
        {
          ...inputState,
          attacker,
          defender: otherPlayer(attacker),
          discZone: startZone,
          prevDiscZone: startZone,
          phase: 'PULL_ROLL',
          lastResolution: {
            title: action.choice === 'attack'
              ? text(`Squadra ${n} sceglie di attaccare`, `Team ${n} chooses to attack`)
              : text(`Squadra ${n} sceglie di difendere`, `Team ${n} chooses to defend`),
            detail: text(`Squadra ${otherPlayer(attacker) + 1} esegue il Pull iniziale.`, `Team ${otherPlayer(attacker) + 1} throws the opening pull.`),
            outcome: 'info',
          },
        },
        'pull',
        text(`Punto 1 — Squadra ${attacker + 1} riceve il Pull iniziale.`, `Point 1 — Team ${attacker + 1} receives the opening pull.`),
      );
    }

    case 'ROLL_PULL': {
      if (inputState.phase !== 'PULL_ROLL') {
        throw new Error(tr('Non è il momento di eseguire il Pull.', 'It isn’t time to pull.'));
      }
      if (action.player !== inputState.defender) {
        throw new Error(tr('Solo la difesa può eseguire il Pull.', 'Only the defense can pull.'));
      }

      const roll = rollD6(rng);
      const rollUpdate = makeRollEvent(inputState, {
        kind: 'pull',
        roller: inputState.defender,
        value: roll,
        label: roll === 6 ? text('Pull perfetto (6)!', 'Perfect pull (6)!') : text(`Pull: ${roll}`, `Pull: ${roll}`),
      });

      if (roll === 6) {
        let s: GameState = {
          ...inputState,
          ...rollUpdate,
          lastClash: null,
          phase: 'PULL_6_CHOICE',
          lastPullRoll: roll,
          lastResolution: {
            title: text('Pull da 6!', 'Pull: a 6!'),
            detail:
              text('Pull perfetto! La difesa sceglie: Trap oppure Ricezione.', 'Perfect pull! The defense chooses: Trap or Catch test.'),
            outcome: 'pull',
            roll,
          },
        };
        return appendLog(s, 'pull', text(`Pull: uscito 6! La difesa sceglie tra Trap e Ricezione.`, `Pull: rolled a 6! The defense chooses between Trap and catch test.`));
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
          title: text(`Pull: uscito ${roll}`, `Pull: rolled ${roll}`),
          detail: text(`Squadra ${inputState.attacker + 1} inizia nella ${zoneLabelForAttacker(startRel).it}.`, `Team ${inputState.attacker + 1} starts in ${zoneLabelForAttacker(startRel).en}.`),
          outcome: 'pull',
          roll,
        },
      };
      return appendLog(
        s,
        'pull',
        text(`Pull (${roll}): Squadra ${inputState.attacker + 1} parte dalla ${zoneLabelForAttacker(startRel).it}.`, `Pull (${roll}): Team ${inputState.attacker + 1} starts from ${zoneLabelForAttacker(startRel).en}.`),
      );
    }

    case 'CHOOSE_PULL_6': {
      if (inputState.phase !== 'PULL_6_CHOICE') {
        throw new Error(tr('Non è il momento di scegliere sul Pull da 6.', 'It isn’t time to choose on a 6 pull.'));
      }
      if (action.player !== inputState.defender) {
        throw new Error(tr('Solo la difesa sceglie sul Pull da 6.', 'Only the defense chooses on a 6 pull.'));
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
            title: text('Trap sul Pull!', 'Trap on the pull!'),
            detail: text(`Squadra ${inputState.attacker + 1} parte dalla propria End Zone e può giocare solo una carta Buco.`, `Team ${inputState.attacker + 1} starts in its own end zone and can only play a Break card.`),
            outcome: 'pull',
            roll: 6,
          },
        };
        s = appendLog(
          s,
          'pull',
          text(`Pull (6 - Trap): Squadra ${inputState.attacker + 1} parte intrappolata in End Zone.`, `Pull (6 - Trap): Team ${inputState.attacker + 1} starts trapped in the end zone.`),
        );
        return resolveTrapState(s);
      }

      // Ricezione: l'attaccante deve tirare per prendere il Pull
      let s: GameState = {
        ...inputState,
        phase: 'PULL_6_CATCH_ROLL',
        lastResolution: {
          title: text('Ricezione del Pull!', 'Catch test!'),
          detail: text(`Squadra ${inputState.attacker + 1} tira il dado: con 3 o più prende il disco, con 1 o 2 lo perde.`, `Team ${inputState.attacker + 1} rolls: 3 or more to catch the disc, on 1 or 2 they lose it.`),
          outcome: 'pull',
          roll: 6,
        },
      };
      return appendLog(
        s,
        'pull',
        text(`Pull (6 - Ricezione): Squadra ${inputState.attacker + 1} tira per non droppare il Pull.`, `Pull (6 - Catch): Team ${inputState.attacker + 1} rolls to catch the pull.`),
      );
    }

    case 'ROLL_PULL_CATCH': {
      if (inputState.phase !== 'PULL_6_CATCH_ROLL') {
        throw new Error(tr('Non è il momento di tirare per la ricezione del Pull.', 'It isn’t time to roll for the pull catch.'));
      }
      if (action.player !== inputState.attacker) {
        throw new Error(tr('Solo l’attacco tira per la ricezione del Pull.', 'Only the offense rolls to catch the pull.'));
      }

      const roll = rollD6(rng);
      const rollUpdate = makeRollEvent(inputState, {
        kind: 'pull_catch',
        roller: inputState.attacker,
        value: roll,
        needed: 3,
        success: roll >= 3,
        label: roll <= 2 ? text(`Pull droppato (${roll})`, `Pull dropped (${roll})`) : text(`Pull ricevuto (${roll})`, `Pull caught (${roll})`),
      });
      if (roll <= 2) {
        // Turnover at the center of what was the offense half (relZone 1 of receiver)
        const dropZone = fromRelZone(1, inputState.attacker);
        return handleTurnover(
          { ...inputState, ...rollUpdate },
          dropZone,
          false,
          text(`Pull droppato! (${roll})`, `Pull dropped! (${roll})`),
          text(`Squadra ${inputState.attacker + 1} lascia cadere il Pull (dado ${roll}). Squadra ${inputState.defender + 1} attacca a un passo dalla meta!`, `Team ${inputState.attacker + 1} drops the pull (rolled ${roll}). Team ${inputState.defender + 1} attacks, one step from the goal!`),
          undefined,
          undefined,
          roll,
          3,
          text('PULL DROPPATO!', 'PULL DROPPED!'),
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
          title: text(`Pull ricevuto! (${roll})`, `Pull caught! (${roll})`),
          detail: text(`Squadra ${inputState.attacker + 1} controlla il disco al centro della propria End Zone.`, `Team ${inputState.attacker + 1} has the disc in the middle of its own end zone.`),
          outcome: 'pull',
          roll,
          needed: 3,
        },
      };
      return appendLog(
        s,
        'pull',
        text(`Ricezione Pull (${roll}): presa sicura, attacco al centro della propria End Zone.`, `Pull catch (${roll}): safe catch, offense starts in the middle of its own end zone.`),
      );
    }

    case 'PLAY_OFFENSE_CARD': {
      if (inputState.phase !== 'OFFENSE_PLAY') {
        throw new Error(tr('Non è la fase di attacco.', 'It isn’t the offense’s turn.'));
      }
      if (action.player !== inputState.attacker) {
        throw new Error(tr('Solo chi è in attacco può giocare una carta attacco.', 'Only the offense can play an offense card.'));
      }

      const hand = inputState.hands[inputState.attacker].offense;
      const cardIndex = hand.findIndex((c) => c.uid === action.cardUid);
      if (cardIndex === -1) {
        throw new Error(tr('Carta attacco non trovata in mano.', 'That offense card isn’t in your hand.'));
      }

      const card = hand[cardIndex];
      const def = OFFENSE_CARDS[card.typeId];
      if (!isOffenseCardPlayable(card.typeId, inputState.trapped)) {
        throw new Error(tr('Sei in Sideline Trap: puoi giocare solo una carta Buco!', 'You’re in a Sideline Trap: you can only play a Break card!'));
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

      // Sapuc: straight into the end zone, whatever the defense has in hand
      if (isSapuc(card.uid)) {
        return handleScore(
          {
            ...inputState,
            hands,
            offenseDeck,
            offenseDiscard: [...offenseDiscard, card],
            pendingOffenseCard: null,
            pendingDefenseCard: null,
          },
          inputState.attacker,
          card.typeId,
          null,
          rng,
          undefined,
          undefined,
          card.uid,
        );
      }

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
          title: text(`Attacco gioca ${def.nameIt}`, `Offense plays ${def.name}`),
          detail: isFreeThrowClash
            ? text('Free Throw attivo! La difesa può rispondere solo con Layout D, Travel oppure passare.', 'Free Throw! The defense can only answer with Layout D or Travel, or pass.')
            : text(`In attesa della risposta difensiva contro ${def.nameIt}.`, `Waiting for the defense to answer ${def.name}.`),
          outcome: 'info',
          offenseCard: card.typeId,
        },
      };

      return appendLog(
        s,
        'throw',
        text(`Squadra ${inputState.attacker + 1} gioca ${def.nameIt}${isFreeThrowClash ? ' (Free Throw!)' : ''}.`, `Team ${inputState.attacker + 1} plays ${def.name}${isFreeThrowClash ? ' (Free Throw!)' : ''}.`),
      );
    }

    case 'PASS_FREE_THROW': {
      if (inputState.phase !== 'DEFENSE_PLAY') {
        throw new Error(tr('Non è la fase di difesa.', 'It isn’t the defense’s turn.'));
      }
      if (action.player !== inputState.defender) {
        throw new Error(tr('Solo la difesa può passare su un Free Throw.', 'Only the defense can pass on a Free Throw.'));
      }
      if (!inputState.isFreeThrowClash || !inputState.pendingOffenseCard) {
        throw new Error(tr('Non puoi passare: la difesa è obbligata a giocare una carta fuori dal Free Throw.', 'You can’t pass: outside a Free Throw the defense must play a card.'));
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
        throw new Error(tr('Non è la fase di difesa.', 'It isn’t the defense’s turn.'));
      }
      if (action.player !== inputState.defender) {
        throw new Error(tr('Solo la difesa può giocare una carta difesa.', 'Only the defense can play a defense card.'));
      }
      if (!inputState.pendingOffenseCard) {
        throw new Error(tr('Manca la carta di attacco da contrastare.', 'There is no offense card to answer.'));
      }

      const offCard = inputState.pendingOffenseCard;
      const offDef = OFFENSE_CARDS[offCard.typeId];
      const defHand = inputState.hands[inputState.defender].defense;
      const defCard = defHand.find((c) => c.uid === action.cardUid);
      if (!defCard) {
        throw new Error(tr('Carta difesa non trovata in mano.', 'That defense card isn’t in your hand.'));
      }

      if (!isDefenseCardPlayable(defCard.typeId, inputState.isFreeThrowClash)) {
        throw new Error(tr('Contro un Free Throw puoi giocare solo Layout D o Travel!', 'Against a Free Throw you can only play Layout D or Travel!'));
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
        const detail = text(`Travel annulla ${offDef.nameIt} senza tiro di dado. L’attacco resta fermo nella stessa posizione e deve giocare un’altra carta.`, `Travel cancels ${offDef.name}, no die roll. The offense stays put and must play another card.`);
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
          badge: text('TRAVEL!', 'TRAVEL!'),
          detail,
        });
        state = discardPendingCards(state, offCard, defCard);
        state = {
          ...state,
          ...clashInfo,
          freeThrowActive: false,
          phase: 'OFFENSE_PLAY',
          lastResolution: {
            title: text('Chiamato Travel!', 'Travel called!'),
            detail,
            outcome: 'cancelled',
            offenseCard: offCard.typeId,
            defenseCard: defCard.typeId,
          },
        };
        state = appendLog(
          state,
          'defense',
          text(`Travel! Annullato ${offDef.nameIt}, disco fermo.`, `Travel! ${offDef.name} cancelled, the disc stays put.`),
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
          text('Layout D — Intercetto!', 'Layout D — Interception!'),
          text(`Difesa spettacolare in tuffo su ${offDef.nameIt}! Turnover nella ${zoneLabelForAttacker(targetRel).it}.`, `Spectacular layout on ${offDef.name}! Turnover in ${zoneLabelForAttacker(targetRel).en}.`),
          offCard.typeId,
          defCard.typeId,
          undefined,
          undefined,
          text('LAYOUT D!', 'LAYOUT D!'),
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
          text('Stall-Out!', 'Stall-Out!'),
          text(`Conteggio scaduto su ${offDef.nameIt}! Turnover nella posizione del lanciatore${wasTrapped ? ' (il disco resta intrappolato!)' : ''}.`, `Stalled out on ${offDef.name}! Turnover where the thrower stands${wasTrapped ? ' (the disc stays trapped!)' : ''}.`),
          offCard.typeId,
          defCard.typeId,
          undefined,
          undefined,
          text('STALL-OUT!', 'STALL-OUT!'),
          offCard.uid,
          defCard.uid,
        );
      }

      // 4. Reset (ex Dump): cancels non-Break and non-Huck throws without roll
      if (defCard.typeId === 'reset' && !offDef.isBreakMark && !offDef.isHuck) {
        const relZone = toRelZone(state.discZone, state.attacker);
        const { sc, dc } = computeClashCoefficients(offCard.typeId, defCard.typeId, relZone);
        const detail = text(`La difesa forza uno scarico: ${offDef.nameIt} è annullato senza tiro di dado. L’attacco deve giocare un’altra carta.`, `The defense forces a reset: ${offDef.name} is cancelled, no die roll. The offense must play another card.`);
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
          badge: text('RESET!', 'RESET!'),
          detail,
        });
        state = discardPendingCards(state, offCard, defCard);
        state = {
          ...state,
          ...clashInfo,
          freeThrowActive: false,
          phase: 'OFFENSE_PLAY',
          lastResolution: {
            title: text('Reset difensivo', 'Forced reset'),
            detail,
            outcome: 'cancelled',
            offenseCard: offCard.typeId,
            defenseCard: defCard.typeId,
          },
        };
        state = appendLog(
          state,
          'defense',
          text(`Reset annulla ${offDef.nameIt} (nessun dado).`, `Reset cancels ${offDef.name} (no roll).`),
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
          title: text(`${offDef.nameIt} vs ${defDef.nameIt}`, `${offDef.name} vs ${defDef.name}`),
          detail: text(`Lancio ${sc} + difesa ${dc}: serve ${neededRoll} o più al dado per completare il lancio.`, `Throw ${sc} + defense ${dc}: roll ${neededRoll} or more to complete the throw.`),
          outcome: 'info',
          offenseCard: offCard.typeId,
          defenseCard: defCard.typeId,
          needed: neededRoll,
        },
      };

      return appendLog(
        clashState,
        'defense',
        text(`Squadra ${state.defender + 1} risponde con ${defDef.nameIt} (serve ${neededRoll} o più).`, `Team ${state.defender + 1} answers with ${defDef.name} (needs ${neededRoll} or more).`),
      );
    }

    case 'ROLL_OFFENSE_THROW': {
      if (inputState.phase !== 'OFFENSE_ROLL') {
        throw new Error(tr('Non è il momento del tiro di dado per il lancio.', 'It isn’t time to roll for the throw.'));
      }
      if (action.player !== inputState.attacker) {
        throw new Error(tr('Solo l’attaccante tira il dado per completare il lancio.', 'Only the offense rolls to complete the throw.'));
      }
      if (
        !inputState.pendingOffenseCard ||
        inputState.pendingNeededRoll === null
      ) {
        throw new Error(tr('Stato scontro incompleto.', 'Incomplete clash state.'));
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
            ? text(`${offDef.nameIt}: uscito ${roll} (serve ${needed} o più)`, `${offDef.name}: rolled ${roll} (needs ${needed} or more)`)
            : roll === 1
              ? text(`Handblock! Dado 1 (serve ${needed} o più)`, `Handblock! Rolled 1 (needs ${needed} or more)`)
              : text(`${offDef.nameIt} fallito: dado ${roll} (serve ${needed} o più)`, `${offDef.name} failed: rolled ${roll} (needs ${needed} or more)`),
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
          text(`Handblock! (Dado 1, serviva ${needed} o più)`, `Handblock! (Rolled 1, needed ${needed} or more)`),
          text(`Lancio bloccato sulla marca! Turnover nella posizione del lanciatore${inputState.trapped ? ' (il disco resta intrappolato!)' : ''}.`, `Blocked by the mark! Turnover where the thrower stands${inputState.trapped ? ' (the disc stays trapped!)' : ''}.`),
          offCard.typeId,
          defCard?.typeId ?? null,
          roll,
          needed,
          text('HANDBLOCK!', 'HANDBLOCK!'),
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
        text(`Passaggio incompleto (Dado ${roll}, serviva ${needed} o più)`, `Incomplete pass (rolled ${roll}, needed ${needed} or more)`),
        text(`${offDef.nameIt} non ricevuto! Turnover nella ${zoneLabelForAttacker(targetRel).it}.`, `${offDef.name} not caught! Turnover in ${zoneLabelForAttacker(targetRel).en}.`),
        offCard.typeId,
        defCard?.typeId ?? null,
        roll,
        needed,
        text('INCOMPLETO!', 'INCOMPLETE!'),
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
    flip: state.flip,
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
