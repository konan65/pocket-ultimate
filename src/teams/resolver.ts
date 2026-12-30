import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST } from '../engine/cards';
import type { CardTypeId } from '../engine/types';
import type { TeamConfig } from './types';

export interface ResolvedCardArt {
  src: string;
  defaultSrc: string;
  isCustom: boolean;
  badgeLabel: string;
  badgeColor: string;
}

const ALL_CARD_IDS: CardTypeId[] = [
  ...ALL_OFFENSE_CARD_LIST.map((c) => c.id),
  ...ALL_DEFENSE_CARD_LIST.map((c) => c.id),
];

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalizeArtList(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

/**
 * Resolves the photo, source badge label, and source team color for a card.
 * - For normal teams: uses the team's custom photo(s) for `cardId` (picking deterministically
 *   by `cardUid` when multiple photos exist), falling back to `./cards/default/${cardId}.jpg`.
 * - For Mix teams (`isMixTeam`): gathers all custom photos across `mixFromTeamIds` for `cardId`,
 *   picking deterministically by `cardUid` and preserving the source team's badge & color!
 */
export function resolveCardArt(
  team: TeamConfig,
  cardId: CardTypeId,
  cardUid: string | undefined,
  allTeams: TeamConfig[],
): ResolvedCardArt {
  const defaultSrc = `./cards/default/${cardId}.jpg`;
  const seed = cardUid ?? cardId;

  if (team.isMixTeam && team.mixFromTeamIds && team.mixFromTeamIds.length > 0) {
    const candidates: Array<{
      src: string;
      badgeLabel: string;
      badgeColor: string;
    }> = [];

    for (const sourceId of team.mixFromTeamIds) {
      const sourceTeam = allTeams.find((t) => t.id === sourceId);
      if (!sourceTeam || sourceTeam.isMixTeam) continue;
      for (const photo of normalizeArtList(sourceTeam.cardArt?.[cardId])) {
        candidates.push({
          src: photo,
          badgeLabel: sourceTeam.shortName,
          badgeColor: sourceTeam.colors.primary,
        });
      }
    }

    if (candidates.length > 0) {
      const picked = candidates[stableHash(`${team.id}:${seed}`) % candidates.length];
      return {
        src: picked.src,
        defaultSrc,
        isCustom: true,
        badgeLabel: picked.badgeLabel,
        badgeColor: picked.badgeColor,
      };
    }

    return {
      src: defaultSrc,
      defaultSrc,
      isCustom: false,
      badgeLabel: team.shortName,
      badgeColor: team.colors.primary,
    };
  }

  const customList = normalizeArtList(team.cardArt?.[cardId]);
  if (customList.length > 0) {
    const picked = customList[stableHash(`${team.id}:${seed}`) % customList.length];
    return {
      src: picked,
      defaultSrc,
      isCustom: true,
      badgeLabel: team.shortName,
      badgeColor: team.colors.primary,
    };
  }

  return {
    src: defaultSrc,
    defaultSrc,
    isCustom: false,
    badgeLabel: team.shortName,
    badgeColor: team.colors.primary,
  };
}

/**
 * Counts how many of the 23 card types currently have at least one custom photo
 * configured for the given team (or aggregated across source teams for Mix).
 */
export function countTeamCustomCards(
  team: TeamConfig,
  allTeams: TeamConfig[],
): number {
  if (team.isMixTeam && team.mixFromTeamIds) {
    return ALL_CARD_IDS.filter((cardId) =>
      team.mixFromTeamIds!.some((sourceId) => {
        const srcTeam = allTeams.find((t) => t.id === sourceId);
        return srcTeam ? normalizeArtList(srcTeam.cardArt?.[cardId]).length > 0 : false;
      }),
    ).length;
  }

  return ALL_CARD_IDS.filter(
    (cardId) => normalizeArtList(team.cardArt?.[cardId]).length > 0,
  ).length;
}
