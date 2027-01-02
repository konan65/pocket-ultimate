import type { Text } from '../i18n';

export type PlayerIndex = 0 | 1;

/**
 * Physical field zones from left to right:
 * 0 = Player 0 End Zone (Player 1's scoring End Zone)
 * 1 = Player 0 Half
 * 2 = Player 1 Half
 * 3 = Player 1 End Zone (Player 0's scoring End Zone)
 */
export type FieldZone = 0 | 1 | 2 | 3;

/**
 * Relative field zones from the current attacker's perspective:
 * 0 = Offense End Zone (own EZ)
 * 1 = Offense Half (own half)
 * 2 = Defense Half (opponent half)
 * 3 = Defense End Zone (target EZ to score)
 */
export type RelativeZone = 0 | 1 | 2 | 3;

export type OffenseCardId =
  | 'backhand'
  | 'forehand'
  | 'hammer'
  | 'scoober'
  | 'break_backhand'
  | 'break_forehand'
  | 'blade'
  | 'huck'
  | 'break_huck';

export type DefenseCardId =
  | 'break_backhand_d'
  | 'break_forehand_d'
  | 'blade_d'
  | 'backhand_d'
  | 'forehand_d'
  | 'hammer_d'
  | 'scoober_d'
  | 'lockdown_backhand_d'
  | 'lockdown_forehand_d'
  | 'travel'
  | 'reset'
  | 'stall_out'
  | 'sideline_trap'
  | 'layout_d';

export type CardTypeId = OffenseCardId | DefenseCardId;

export type OffenseCategory = 'safe' | 'risky' | 'special';
export type DefenseCategory = 'simple' | 'strong' | 'special';

export interface OffenseCardDef {
  id: OffenseCardId;
  name: string;
  nameIt: string;
  legacyName: string;
  deck: 'offense';
  category: OffenseCategory;
  quantity: number;
  /** Skill Coefficient (0 for safe throws, fixed for risky, zone-based for hucks) */
  sc: number;
  /** Zone-based SC map keyed by RelativeZone (0, 1, 2) for Huck / Break Huck */
  scByRelZone?: Record<0 | 1 | 2, number>;
  hasSpecialRule: boolean;
  advance: 'one_zone' | 'end_zone';
  isBreakMark: boolean;
  isHuck: boolean;
  grantsFreeThrow: boolean;
  description: string;
}

export interface DefenseCardDef {
  id: DefenseCardId;
  name: string;
  nameIt: string;
  legacyName: string;
  deck: 'defense';
  category: DefenseCategory;
  quantity: number;
  /** Defense Coefficient added when effectiveAgainst matches the offense card */
  dc: number | null;
  hasSpecialRule: boolean;
  effectiveAgainst: OffenseCardId[];
  effectiveLabel: string;
  description: string;
}

export interface CardInstance<T extends CardTypeId = CardTypeId> {
  uid: string;
  typeId: T;
}

export type OffenseCardInstance = CardInstance<OffenseCardId>;
export type DefenseCardInstance = CardInstance<DefenseCardId>;

/** Before the first pull both captains flip a disc. `up`: it landed right side up. */
export type FlipCall = 'same' | 'different';
export interface FlipState {
  /** Who says how the discs will land */
  caller: PlayerIndex;
  call: FlipCall | null;
  /** One disc for each player, null until the call */
  up: [boolean, boolean] | null;
  /** Who guessed, or gained from the other's mistake: chooses how to start */
  winner: PlayerIndex | null;
}

export type GamePhase =
  | 'FLIP_CALL'
  | 'FLIP_CHOICE'
  | 'PULL_ROLL'
  | 'PULL_6_CHOICE'
  | 'PULL_6_CATCH_ROLL'
  | 'OFFENSE_PLAY'
  | 'DEFENSE_PLAY'
  | 'OFFENSE_ROLL'
  | 'GAME_OVER';

export interface PlayerHandState {
  offense: OffenseCardInstance[];
  defense: DefenseCardInstance[];
}

export interface ActionLogEntry {
  id: number;
  pointNumber: number;
  type: 'pull' | 'throw' | 'defense' | 'roll' | 'turnover' | 'score' | 'rule';
  text: Text;
}

export interface LastResolution {
  title: Text;
  detail: Text;
  outcome: 'complete' | 'turnover' | 'cancelled' | 'score' | 'pull' | 'info';
  roll?: number;
  needed?: number;
  offenseCard?: OffenseCardId;
  defenseCard?: DefenseCardId | null;
}

export interface LastRollEvent {
  seq: number;
  kind: 'pull' | 'pull_catch' | 'throw';
  roller: PlayerIndex;
  value: number;
  needed?: number;
  success?: boolean;
  label: Text;
}

export interface LastClash {
  seq: number;
  attacker: PlayerIndex;
  defender: PlayerIndex;
  offenseCard: OffenseCardId;
  defenseCard: DefenseCardId | null;
  offenseUid?: string;
  defenseUid?: string | null;
  sc: number;
  dc: number;
  needed: number | null;
  roll: number | null;
  outcome: 'complete' | 'turnover' | 'cancelled' | 'score';
  badge: Text;
  detail: Text;
}

export interface GameState {
  scoreLimit: number;
  scores: [number, number];
  pointNumber: number;
  attacker: PlayerIndex;
  defender: PlayerIndex;
  discZone: FieldZone;
  prevDiscZone: FieldZone;
  trapped: boolean;
  trapStallCount: 0 | 1;
  freeThrowActive: boolean;
  phase: GamePhase;
  /** Absent when the match starts straight from the pull */
  flip?: FlipState;

  /** Separate decks and discard piles (never mixed) */
  offenseDeck: OffenseCardInstance[];
  offenseDiscard: OffenseCardInstance[];
  defenseDeck: DefenseCardInstance[];
  defenseDiscard: DefenseCardInstance[];

  hands: [PlayerHandState, PlayerHandState];

  pendingOffenseCard: OffenseCardInstance | null;
  pendingDefenseCard: DefenseCardInstance | null;
  pendingNeededRoll: number | null;
  isFreeThrowClash: boolean;

  lastPullRoll: number | null;
  lastResolution: LastResolution | null;
  lastRollEvent: LastRollEvent | null;
  lastClash: LastClash | null;
  eventSeq: number;
  winner: PlayerIndex | null;
  log: ActionLogEntry[];
  nextLogId: number;
}

/**
 * Sanitized view sent to a player in online mode so they cannot inspect
 * the opponent's hidden hands or deck order.
 */
export interface PublicPlayerView {
  scoreLimit: number;
  scores: [number, number];
  pointNumber: number;
  attacker: PlayerIndex;
  defender: PlayerIndex;
  discZone: FieldZone;
  prevDiscZone: FieldZone;
  trapped: boolean;
  trapStallCount: 0 | 1;
  freeThrowActive: boolean;
  phase: GamePhase;
  flip?: FlipState;

  offenseDeckCount: number;
  offenseDiscardCount: number;
  offenseDiscard: OffenseCardInstance[];
  defenseDeckCount: number;
  defenseDiscardCount: number;
  defenseDiscard: DefenseCardInstance[];

  myIndex: PlayerIndex;
  myHand: PlayerHandState;
  opponentOffenseCount: number;
  opponentDefenseCount: number;

  pendingOffenseCard: OffenseCardInstance | null;
  pendingDefenseCard: DefenseCardInstance | null;
  pendingNeededRoll: number | null;
  isFreeThrowClash: boolean;

  lastPullRoll: number | null;
  lastResolution: LastResolution | null;
  lastRollEvent: LastRollEvent | null;
  lastClash: LastClash | null;
  winner: PlayerIndex | null;
  log: ActionLogEntry[];
}

export type Pull6Choice = 'TRAP_IN_ENDZONE' | 'DROP_PULL_ROLL';

export type PlayerAction =
  | { type: 'CALL_FLIP'; player: PlayerIndex; call: FlipCall }
  | { type: 'CHOOSE_START'; player: PlayerIndex; choice: 'attack' | 'defend' }
  | { type: 'ROLL_PULL'; player: PlayerIndex }
  | { type: 'CHOOSE_PULL_6'; player: PlayerIndex; choice: Pull6Choice }
  | { type: 'ROLL_PULL_CATCH'; player: PlayerIndex }
  | { type: 'PLAY_OFFENSE_CARD'; player: PlayerIndex; cardUid: string }
  | { type: 'PLAY_DEFENSE_CARD'; player: PlayerIndex; cardUid: string }
  | { type: 'PASS_FREE_THROW'; player: PlayerIndex }
  | { type: 'ROLL_OFFENSE_THROW'; player: PlayerIndex };
