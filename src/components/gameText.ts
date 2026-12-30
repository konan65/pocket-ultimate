import { DEFENSE_CARDS, OFFENSE_CARDS } from '../engine/cards';
import { getClashDifficulty, getTargetRelZone } from '../engine/engine';
import type { DefenseCardId, OffenseCardId, RelativeZone } from '../engine/types';
import type { TeamConfig } from '../teams';

export type TeamPair = readonly [TeamConfig, TeamConfig];

/** The engine speaks of "Squadra 1/2": show the names the players picked instead. */
export function withTeamNames(text: string, teams: TeamPair): string {
  const sameTeam = teams[0].id === teams[1].id;
  return text.replace(/Squadra ([12])/g, (_, n: string) => {
    const { name } = teams[Number(n) - 1];
    return sameTeam ? `${name} (${n})` : name;
  });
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

  if (defenseId === 'travel') return `Annulla ${offense.name}: l’attacco deve giocare un’altra carta.`;
  if (defenseId === 'layout_d') return `Intercetti ${offense.name}: turnover senza dado.`;
  if (defenseId === 'stall_out') return 'Turnover immediato, senza dado.';
  if (defenseId === 'reset' && isEffective) {
    return `Annulla ${offense.name}: l’attacco deve giocare un’altra carta.`;
  }

  const { needed } = getClashDifficulty(offenseId, defenseId, relZone);
  const outcome =
    needed === 0
      ? `${offense.name} riesce senza dado`
      : needed > 6
        ? `${offense.name} non può riuscire`
        : `${offense.name} riesce con ${needed}+`;

  if (defenseId === 'sideline_trap') {
    const traps = isEffective && !trapped && getTargetRelZone(offenseId, relZone) !== 3;
    return traps ? `${outcome}, ma poi l’attacco è intrappolato.` : `Nessun effetto: ${outcome}.`;
  }
  return isEffective ? `${outcome}.` : `Nessun effetto: ${outcome}.`;
}
