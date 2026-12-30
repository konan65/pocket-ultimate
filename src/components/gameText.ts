import { DEFENSE_CARDS, OFFENSE_CARDS, getOffenseSkillCoefficient } from '../engine/cards';
import {
  getActingPlayer,
  getClashDifficulty,
  getTargetRelZone,
  isDefenseCardPlayable,
  isOffenseCardPlayable,
  toRelZone,
} from '../engine/engine';
import type {
  DefenseCardId,
  DefenseCardInstance,
  OffenseCardId,
  OffenseCardInstance,
  PlayerAction,
  PublicPlayerView,
  RelativeZone,
} from '../engine/types';
import type { TeamConfig } from '../teams';

export type TeamPair = readonly [TeamConfig, TeamConfig];

export type SelectedCard =
  | { deck: 'offense'; card: OffenseCardInstance }
  | { deck: 'defense'; card: DefenseCardInstance };

/** The engine speaks of "Squadra 1/2": show the names the players picked instead. */
export function withTeamNames(text: string, teams: TeamPair): string {
  const sameTeam = teams[0].id === teams[1].id;
  return text.replace(/Squadra ([12])/g, (_, n: string) => {
    const { name } = teams[Number(n) - 1];
    return sameTeam ? `${name} (${n})` : name;
  });
}

/** The move this card would make right now, or null if it cannot be played. */
export function getPlayAction(view: PublicPlayerView, selected: SelectedCard): PlayerAction | null {
  const player = view.myIndex;
  if (getActingPlayer(view) !== player) return null;
  if (selected.deck === 'offense') {
    return view.phase === 'OFFENSE_PLAY' &&
      isOffenseCardPlayable(selected.card.typeId, view.trapped)
      ? { type: 'PLAY_OFFENSE_CARD', player, cardUid: selected.card.uid }
      : null;
  }
  return view.phase === 'DEFENSE_PLAY' &&
    isDefenseCardPlayable(selected.card.typeId, view.isFreeThrowClash)
    ? { type: 'PLAY_DEFENSE_CARD', player, cardUid: selected.card.uid }
    : null;
}

const DEFENSE_SUMMARY: Partial<Record<DefenseCardId, { label: string; text: string }>> = {
  travel: { label: 'Annulla', text: 'Annulla qualsiasi lancio, anche un Free Throw.' },
  reset: { label: 'Annulla', text: 'Annulla il lancio. Non funziona contro Break e Huck.' },
  stall_out: { label: 'Turnover', text: 'Il disco diventa tuo dove si trova. Non vale sui Free Throw.' },
  layout_d: { label: 'Intercetta', text: 'Prendi il disco dove sarebbe arrivato, anche su Free Throw.' },
  sideline_trap: {
    label: 'Intrappola',
    text: 'Non ferma il lancio, ma poi l’attacco può giocare solo Break. Non vale contro Break e Huck.',
  },
};

export interface CardLabel {
  text: string;
  /** The text is a die roll: show the die next to it */
  die: boolean;
  /** The card would do nothing against the throw on the table */
  useless: boolean;
}

/** The few words at the bottom of a card: what it takes, or what it does. */
export function getCardLabel(view: PublicPlayerView, selected: SelectedCard): CardLabel {
  const relZone = toRelZone(view.discZone, view.attacker);
  if (selected.deck === 'offense') {
    // Out of my attack the disc position is not mine: use the start of a point
    const myZone = view.attacker === view.myIndex ? relZone : 0;
    const needed = getOffenseSkillCoefficient(selected.card.typeId, myZone);
    return needed === 0
      ? { text: 'Sicuro', die: false, useless: false }
      : { text: `${needed}+`, die: true, useless: false };
  }

  const id = selected.card.typeId;
  const offenseId =
    view.phase === 'DEFENSE_PLAY' && view.defender === view.myIndex
      ? view.pendingOffenseCard?.typeId
      : undefined;
  if (offenseId && !view.isFreeThrowClash) {
    const noTrap =
      id === 'sideline_trap' && (view.trapped || getTargetRelZone(offenseId, relZone) === 3);
    if (noTrap || !DEFENSE_CARDS[id].effectiveAgainst.includes(offenseId)) {
      return { text: 'No effetto', die: false, useless: true };
    }
    if (!DEFENSE_SUMMARY[id]) {
      const { needed } = getClashDifficulty(offenseId, id, relZone);
      return needed > 6
        ? { text: 'Blocca', die: false, useless: false }
        : { text: `${needed}+`, die: true, useless: false };
    }
  }
  const summary = DEFENSE_SUMMARY[id];
  return summary
    ? { text: summary.label, die: false, useless: false }
    : { text: `+${DEFENSE_CARDS[id].dc}`, die: true, useless: false };
}

/** What the card is, in one plain sentence. */
export function describeCard({ deck, card }: SelectedCard): string {
  if (deck === 'defense') {
    const def = DEFENSE_CARDS[card.typeId];
    return (
      DEFENSE_SUMMARY[card.typeId]?.text ??
      `Difesa contro ${OFFENSE_CARDS[def.effectiveAgainst[0]].name}: alza di ${def.dc} il numero da fare al dado.`
    );
  }
  const def = OFFENSE_CARDS[card.typeId];
  if (def.isHuck) {
    return `Lancio lungo fino alla meta${def.isBreakMark ? ', valido anche in Sideline Trap' : ''}.`;
  }
  if (def.isBreakMark) {
    return 'Avanzi di una zona, esci dalla Sideline Trap e poi hai un Free Throw.';
  }
  return def.sc === 0 ? 'Lancio sicuro: avanzi di una zona.' : 'Lancio rischioso: avanzi di una zona.';
}

/** What playing this throw leads to from the current position. */
export function describeOffenseEffect(
  offenseId: OffenseCardId,
  relZone: RelativeZone,
  freeThrow: boolean,
): string {
  const target = getTargetRelZone(offenseId, relZone);
  const reward =
    target === 3
      ? 'fai meta'
      : target === 2
        ? 'arrivi nella metà avversaria'
        : 'arrivi nella tua metà campo';
  if (freeThrow && !OFFENSE_CARDS[offenseId].isHuck) {
    return `${reward} senza dado: possono fermarti solo Layout D e Travel.`;
  }
  const needed = getOffenseSkillCoefficient(offenseId, relZone);
  return needed === 0
    ? `${reward} senza dado, se la difesa non ha la carta giusta.`
    : `con ${needed} o più al dado ${reward}. La difesa può alzare il numero.`;
}

/** What playing this defense card does against the throw on the table. */
export function describeDefenseEffect(
  defenseId: DefenseCardId,
  offenseId: OffenseCardId,
  relZone: RelativeZone,
  trapped: boolean,
): string {
  const offense = OFFENSE_CARDS[offenseId];
  const isEffective = DEFENSE_CARDS[defenseId].effectiveAgainst.includes(offenseId);

  if (defenseId === 'travel' || (defenseId === 'reset' && isEffective)) {
    return `annulli ${offense.name} e l’attacco deve giocare un’altra carta.`;
  }
  if (defenseId === 'layout_d') return `intercetti ${offense.name} e il disco è tuo.`;
  if (defenseId === 'stall_out') return 'il disco è subito tuo.';

  const { needed } = getClashDifficulty(offenseId, defenseId, relZone);
  const outcome =
    needed === 0
      ? `${offense.name} riesce senza dado`
      : needed > 6
        ? `${offense.name} non può riuscire`
        : `${offense.name} riesce con ${needed} o più al dado`;

  if (defenseId === 'sideline_trap') {
    const traps = isEffective && !trapped && getTargetRelZone(offenseId, relZone) !== 3;
    return traps ? `${outcome}, ma poi l’attacco è intrappolato.` : `nessun effetto, ${outcome}.`;
  }
  return isEffective ? `${outcome}.` : `nessun effetto, ${outcome}.`;
}

/** Consequence of playing the selected card now, or why it cannot be played. */
export function describePlay(view: PublicPlayerView, selected: SelectedCard): string {
  const relZone = toRelZone(view.discZone, view.attacker);
  if (getPlayAction(view, selected)) {
    if (selected.deck === 'offense') {
      return `Se la giochi: ${describeOffenseEffect(selected.card.typeId, relZone, view.freeThrowActive)}`;
    }
    if (view.pendingOffenseCard) {
      return `Se la giochi: ${describeDefenseEffect(
        selected.card.typeId,
        view.pendingOffenseCard.typeId,
        relZone,
        view.trapped,
      )}`;
    }
  }
  if (view.phase === 'OFFENSE_PLAY' && view.attacker === view.myIndex && selected.deck === 'offense') {
    return 'Ora non puoi: in Sideline Trap valgono solo le carte Break.';
  }
  if (view.phase === 'DEFENSE_PLAY' && view.defender === view.myIndex && selected.deck === 'defense') {
    return 'Ora non puoi: contro un Free Throw valgono solo Layout D e Travel.';
  }
  return selected.deck === 'offense' ? 'Si gioca quando attacchi.' : 'Si gioca quando difendi, dopo il lancio.';
}
