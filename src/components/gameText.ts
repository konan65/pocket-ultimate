import { pick, text, tr, type Text } from '../i18n';
import { DEFENSE_CARDS, OFFENSE_CARDS, getCardName, isSapuc, getOffenseSkillCoefficient } from '../engine/cards';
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
export function withTeamNames(message: Text | string, teams: TeamPair): string {
  const sameTeam = teams[0].id === teams[1].id;
  return pick(message).replace(/(?:Squadra|Team) ([12])/g, (_, n: string) => {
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

const DEFENSE_SUMMARY: Partial<Record<DefenseCardId, { label: Text; text: Text }>> = {
  travel: { label: text('Annulla', 'Cancel'), text: text('Annulla qualsiasi lancio, anche un Free Throw.', 'Cancels any throw, even a Free Throw.') },
  reset: { label: text('Annulla', 'Cancel'), text: text('Annulla il lancio. Non funziona contro Buco e Sparone.', 'Cancels the throw. Doesn’t work on Breaks and Hucks.') },
  stall_out: { label: text('Turnover', 'Turnover'), text: text('Il disco diventa tuo dove si trova. Non vale sui Free Throw.', 'You get the disc where it is. Doesn’t work on Free Throws.') },
  layout_d: { label: text('Intercetta', 'Intercept'), text: text('Prendi il disco dove sarebbe arrivato, anche su Free Throw.', 'You catch the disc where it would have landed, even on a Free Throw.') },
  sideline_trap: {
    label: text('Intrappola', 'Trap'),
    text: text('Non ferma il lancio, ma poi l’attacco può giocare solo un Buco. Non vale contro Buco e Sparone.', 'Doesn’t stop the throw, but then the offense can only play Break cards. Doesn’t work on Breaks and Hucks.'),
  },
};

const atLeast = (n: number) => tr(`${n} o più`, `${n} or more`);

/** What a throw needs on the die, wherever it is played from. */
export function describeOffenseShort(id: OffenseCardId): string {
  const { sc, scByRelZone } = OFFENSE_CARDS[id];
  if (scByRelZone) {
    const [endZone, ownHalf, otherHalf] = [scByRelZone[0], scByRelZone[1], scByRelZone[2]];
    return tr(
      `Dado: ${endZone}, ${ownHalf} o ${otherHalf} secondo la zona`,
      `Die: ${endZone}, ${ownHalf} or ${otherHalf} by zone`,
    );
  }
  return sc === 0 ? tr('Sicuro', 'Safe') : `${tr('Dado:', 'Die:')} ${atLeast(sc)}`;
}

/** What a defense does: its effect, or how much it adds to the number to roll. */
export function describeDefenseShort(id: DefenseCardId): string {
  const summary = DEFENSE_SUMMARY[id];
  return summary ? pick(summary.label) : tr(`Difesa +${DEFENSE_CARDS[id].dc}`, `Defense +${DEFENSE_CARDS[id].dc}`);
}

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
  if (isSapuc(selected.card.uid)) {
    return { text: tr('META!', 'GOAL!'), die: false, useless: false };
  }
  if (selected.deck === 'offense') {
    // Out of my attack the disc position is not mine: use the start of a point
    const myZone = view.attacker === view.myIndex ? relZone : 0;
    const needed = getOffenseSkillCoefficient(selected.card.typeId, myZone);
    return needed === 0
      ? { text: tr('Sicuro', 'Safe'), die: false, useless: false }
      : { text: atLeast(needed), die: true, useless: false };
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
      return { text: tr('No effetto', 'No effect'), die: false, useless: true };
    }
    if (!DEFENSE_SUMMARY[id]) {
      const { needed } = getClashDifficulty(offenseId, id, relZone);
      return needed > 6
        ? { text: tr('Blocca', 'Block'), die: false, useless: false }
        : { text: atLeast(needed), die: true, useless: false };
    }
  }
  const summary = DEFENSE_SUMMARY[id];
  return summary
    ? { text: pick(summary.label), die: false, useless: false }
    : { text: describeDefenseShort(id), die: false, useless: false };
}

/** What the card is, in one plain sentence. */
export function describeCard({ deck, card }: SelectedCard): string {
  if (deck === 'defense') {
    const def = DEFENSE_CARDS[card.typeId];
    const summary = DEFENSE_SUMMARY[card.typeId];
    if (summary) return pick(summary.text);
    return (
      tr(
        `Difesa contro ${getCardName(def.effectiveAgainst[0])}: alza di ${def.dc} il numero da fare al dado.`,
        `Defense against ${OFFENSE_CARDS[def.effectiveAgainst[0]].name}: raises the number to roll by ${def.dc}.`,
      )
    );
  }
  if (isSapuc(card.uid)) {
    return tr('Sapuc è fortissimo: lancia direttamente in meta!', 'Sapuc is unstoppable: he throws it straight into the end zone!');
  }
  const def = OFFENSE_CARDS[card.typeId];
  if (def.isHuck) {
    return def.isBreakMark
      ? tr(
          'Lancio lungo fino alla meta, valido anche in Sideline Trap.',
          'Long throw all the way to the goal, allowed in a Sideline Trap too.',
        )
      : tr('Lancio lungo fino alla meta.', 'Long throw all the way to the goal.');
  }
  if (def.isBreakMark) {
    return tr('Avanzi di una zona, esci dalla Sideline Trap e poi hai un Free Throw.', 'Moves up one zone, breaks the Sideline Trap and then gives you a Free Throw.');
  }
  return def.sc === 0 ? tr('Lancio sicuro: avanzi di una zona.', 'Safe throw: moves up one zone.') : tr('Lancio rischioso: avanzi di una zona.', 'Risky throw: moves up one zone.');
}

/** The throw in three short lines, from the point of view of whoever is looking. */
export function describeThrow(
  view: PublicPlayerView,
  offenseId: OffenseCardId,
  uid?: string,
): { title: string; needs: string; miss: string | null } {
  if (isSapuc(uid)) {
    return {
      title: tr('Sapuc: META sicura!', 'Sapuc: a sure GOAL!'),
      needs: tr('Niente dado, e la difesa non può rispondere', 'No roll, and the defense can’t answer'),
      miss: null,
    };
  }
  const card = OFFENSE_CARDS[offenseId];
  const name = getCardName(offenseId);
  const mine = view.attacker === view.myIndex;
  const relZone = toRelZone(view.discZone, view.attacker);
  const goal = getTargetRelZone(offenseId, relZone) === 3;

  let title: string;
  if (card.isHuck) {
    title = mine
      ? tr(`${name}: dritto in meta!`, `${name}: straight to the goal!`)
      : tr(`${name}: vanno dritti in meta!`, `${name}: they go straight for the goal!`);
  } else if (goal) {
    title = mine
      ? tr(`${name}: puoi segnare!`, `${name}: you can score!`)
      : tr(`${name}: possono segnare!`, `${name}: they can score!`);
  } else if (card.grantsFreeThrow) {
    title = tr(
      `${name}: ${mine ? 'avanzi' : 'avanzano'}, poi Free Throw`,
      `${name}: one zone up, then a Free Throw`,
    );
  } else {
    title = tr(
      `${name}: ${mine ? 'avanzi' : 'avanzano'} di una zona`,
      `${name}: one zone up`,
    );
  }

  const freeThrow = (view.freeThrowActive || view.isFreeThrowClash) && !card.isHuck;
  // Once the defense has answered, the number on the table is the real one
  const needed =
    view.pendingNeededRoll ?? (freeThrow ? 0 : getOffenseSkillCoefficient(offenseId, relZone));
  if (needed === 0) {
    return {
      title,
      needs: freeThrow
        ? tr('Senza dado: solo Layout D o Travel lo fermano', 'No roll: only Layout D or Travel stop it')
        : tr('Senza dado, salvo una buona difesa', 'No roll, unless the defense is good'),
      miss: null,
    };
  }

  const number = needed >= 6 ? String(needed) : atLeast(needed);
  const needs = goal
    ? mine
      ? tr(`Fai meta con ${number} al dado`, `You score on ${number}`)
      : tr(`Segnano con ${number} al dado`, `They score on ${number}`)
    : tr(`Riesce con ${number} al dado`, `Succeeds on ${number}`);
  let miss: string;
  if (goal) {
    miss = mine
      ? tr('Se sbagli: disco a loro in fondo al campo; con 1, da qui', 'If you miss: their disc at the far end; on a 1, from here')
      : tr('Se sbagliano: disco a te dalla tua End Zone; con 1, da lì', 'If they miss: your disc from your end zone; on a 1, from there');
  } else {
    miss = mine
      ? tr('Se sbagli: turnover, il disco va a loro', 'If you miss: turnover, they get the disc')
      : tr('Se sbagliano: turnover, il disco è tuo', 'If they miss: turnover, you get the disc');
  }
  return { title, needs, miss };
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
      ? tr('fai meta', 'you score')
      : target === 2
        ? tr('arrivi nella metà avversaria', 'you reach the opponent’s half')
        : tr('arrivi nella tua metà campo', 'you reach your own half');
  if (freeThrow && !OFFENSE_CARDS[offenseId].isHuck) {
    return tr(
      `${reward} senza dado: possono fermarti solo Layout D e Travel.`,
      `${reward} without a roll: only Layout D and Travel can stop you.`,
    );
  }
  const needed = getOffenseSkillCoefficient(offenseId, relZone);
  return needed === 0
    ? tr(
        `${reward} senza dado, se la difesa non ha la carta giusta.`,
        `${reward} without a roll, unless the defense has the right card.`,
      )
    : tr(
        `con ${needed} o più al dado ${reward}. La difesa può alzare il numero.`,
        `roll ${needed} or more and ${reward}. The defense can raise the number.`,
      );
}

/** What playing this defense card does against the throw on the table. */
export function describeDefenseEffect(
  defenseId: DefenseCardId,
  offenseId: OffenseCardId,
  relZone: RelativeZone,
  trapped: boolean,
): string {
  const offense = OFFENSE_CARDS[offenseId];
  const offLabel = getCardName(offenseId);
  const isEffective = DEFENSE_CARDS[defenseId].effectiveAgainst.includes(offenseId);

  if (defenseId === 'travel' || (defenseId === 'reset' && isEffective)) {
    return tr(
      `annulli ${offLabel} e l’attacco deve giocare un’altra carta.`,
      `you cancel ${offense.name} and the offense must play another card.`,
    );
  }
  if (defenseId === 'layout_d') return tr(
      `intercetti ${offLabel} e il disco è tuo.`,
      `you intercept ${offense.name} and get the disc.`,
    );
  if (defenseId === 'stall_out') return tr('il disco è subito tuo.', 'you get the disc right away.');

  const { needed } = getClashDifficulty(offenseId, defenseId, relZone);
  const outcome =
    needed === 0
      ? tr(`${offLabel} riesce senza dado`, `${offense.name} succeeds without a roll`)
      : needed > 6
        ? tr(`${offLabel} non può riuscire`, `${offense.name} can’t succeed`)
        : tr(
            `${offLabel} riesce con ${needed} o più al dado`,
            `${offense.name} succeeds on ${needed} or more`,
          );

  if (defenseId === 'sideline_trap') {
    const traps = isEffective && !trapped && getTargetRelZone(offenseId, relZone) !== 3;
    return traps
      ? tr(`${outcome}, ma poi l’attacco è intrappolato.`, `${outcome}, but then the offense is trapped.`)
      : tr(`nessun effetto, ${outcome}.`, `no effect, ${outcome}.`);
  }
  return isEffective ? `${outcome}.` : tr(`nessun effetto, ${outcome}.`, `no effect, ${outcome}.`);
}

/** Consequence of playing the selected card now, or why it cannot be played. */
export function describePlay(view: PublicPlayerView, selected: SelectedCard): string {
  const relZone = toRelZone(view.discZone, view.attacker);
  if (getPlayAction(view, selected)) {
    if (isSapuc(selected.card.uid)) {
      return tr('Giocala: fai subito meta, senza dado e senza difesa.', 'Play it: you score right away, no roll and no defense.');
    }
    if (selected.deck === 'offense') {
      return `${tr('Se la giochi:', 'If you play it:')} ${describeOffenseEffect(selected.card.typeId, relZone, view.freeThrowActive)}`;
    }
    if (view.pendingOffenseCard) {
      return `${tr('Se la giochi:', 'If you play it:')} ${describeDefenseEffect(
        selected.card.typeId,
        view.pendingOffenseCard.typeId,
        relZone,
        view.trapped,
      )}`;
    }
  }
  if (view.phase === 'OFFENSE_PLAY' && view.attacker === view.myIndex && selected.deck === 'offense') {
    return tr('Ora non puoi: in Sideline Trap valgono solo le carte Buco.', 'Not now: in a Sideline Trap only Break cards are allowed.');
  }
  if (view.phase === 'DEFENSE_PLAY' && view.defender === view.myIndex && selected.deck === 'defense') {
    return tr('Ora non puoi: contro un Free Throw valgono solo Layout D e Travel.', 'Not now: against a Free Throw only Layout D and Travel are allowed.');
  }
  return selected.deck === 'offense' ? tr('Si gioca quando attacchi.', 'Played when you’re on offense.') : tr('Si gioca quando difendi, dopo il lancio.', 'Played on defense, after the throw.');
}
