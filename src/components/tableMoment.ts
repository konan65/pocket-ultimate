import { tr } from '../i18n';
import { getCardName } from '../engine/cards';
import type { PublicPlayerView } from '../engine/types';
import { withTeamNames, type TeamPair } from './gameText';

/** Something that changes who plays, or how: told in big letters over the field. */
export interface TableMoment {
  title: string;
  /** What it means for the player, first of all who has the disc */
  effect: string;
  reason: string;
  /** Good news for the player looking at this screen */
  good: boolean;
}

export function describeMoment(view: PublicPlayerView, teams: TeamPair): TableMoment | null {
  const last = view.lastResolution;
  if (!last || view.phase !== 'OFFENSE_PLAY') return null;

  const mine = view.attacker === view.myIndex;
  const attacker = withTeamNames(`Squadra ${view.attacker + 1}`, teams);
  const offense = last.offenseCard && getCardName(last.offenseCard);
  const defense = last.defenseCard && getCardName(last.defenseCard);

  if (last.outcome === 'cancelled') {
    return {
      title: tr('Lancio annullato!', 'Throw cancelled!'),
      effect: mine
        ? tr('Il disco resta a te: gioca un’altra carta', 'You keep the disc: play another card')
        : tr(`${attacker} deve giocare un’altra carta`, `${attacker} must play another card`),
      reason: tr(`${defense} ha annullato ${offense}`, `${defense} cancelled ${offense}`),
      good: !mine,
    };
  }

  if (last.outcome === 'turnover') {
    // Neither player had a Break: the disc is back where it was
    if (view.log[0]?.type === 'rule') {
      return {
        title: tr('Doppio Stall!', 'Double stall!'),
        effect: mine
          ? tr('Il disco torna a te', 'You get the disc back')
          : tr(`Il disco torna a ${attacker}`, `${attacker} gets the disc back`),
        reason: tr('Nessuno dei due ha una carta Buco', 'Neither player has a Break card'),
        good: mine,
      };
    }
    const { roll, needed } = last;
    let reason: string;
    if (!offense) {
      reason = roll
        ? tr('Il Pull è caduto', 'The pull was dropped')
        : tr('Bloccati nella Trap senza una carta Buco', 'Stuck in the Trap with no Break card');
    } else if (last.defenseCard === 'layout_d') {
      reason = tr(`${defense} ha intercettato ${offense}`, `${defense} intercepted ${offense}`);
    } else if (!roll) {
      reason = tr(`${defense} ha fermato ${offense}`, `${defense} stopped ${offense}`);
    } else if (roll === 1) {
      reason = tr(`Handblock: con 1 ${offense} è bloccato`, `Handblock: a 1 blocks ${offense}`);
    } else if (view.lastClash?.dc) {
      reason = tr(
        `${defense} ha fermato ${offense}: dado ${roll}, serviva ${needed}`,
        `${defense} stopped ${offense}: rolled ${roll}, needed ${needed}`,
      );
    } else {
      reason = tr(
        `${offense} sbagliato: dado ${roll}, serviva ${needed}`,
        `${offense} missed: rolled ${roll}, needed ${needed}`,
      );
    }
    return {
      title: 'Turnover!',
      effect: mine
        ? view.trapped
          ? tr('Il disco è tuo, ma serve un Buco!', 'It’s your disc, but you need a Break!')
          : tr('Il disco è tuo: ora attacchi!', 'It’s your disc: you’re on offense!')
        : tr(`Il disco passa a ${attacker}: ora difendi`, `${attacker} gets the disc: you’re on defense`),
      reason,
      good: mine,
    };
  }

  // A Break that got through: the next throw is free, and the Trap is gone
  if (view.freeThrowActive && last.outcome === 'complete') {
    return {
      title: tr('Buco riuscito!', 'Break completed!'),
      effect: mine
        ? tr('Free Throw: il prossimo lancio è gratis', 'Free Throw: your next throw is free')
        : tr(`Free Throw per ${attacker}: rispondi solo con Layout D o Travel`, `Free Throw for ${attacker}: answer only with Layout D or Travel`),
      reason: mine
        ? tr('Sei libero dalla Trap. Vale per ogni lancio tranne lo Sparone', 'You’re free of the Trap. Works on every throw but the Huck')
        : tr('La difesa può usare solo Layout D, Travel o passare', 'The defense can only use Layout D, Travel or pass'),
      good: mine,
    };
  }

  if (view.trapped && (last.outcome === 'complete' || last.outcome === 'pull')) {
    return {
      title: tr('Trappato linea!', 'Sideline Trap!'),
      effect: mine
        ? tr('Puoi giocare solo una carta Buco', 'You can only play a Break card')
        : tr(`${attacker} può giocare solo una carta Buco`, `${attacker} can only play a Break card`),
      reason: offense
        ? tr(`${offense} arriva, ma la difesa lo intrappola`, `${offense} gets there, but the defense traps it`)
        : tr('Dopo il Pull perfetto', 'After the perfect pull'),
      good: !mine,
    };
  }
  return null;
}
