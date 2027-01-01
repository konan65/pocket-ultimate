import { describe, expect, it } from 'vitest';
import {
  LSDF_TEAMS,
  TEAMS,
  countTeamCustomCards,
  getTeamById,
  resolveCardArt,
} from './index';
import type { TeamConfig } from './types';

describe('LSDF Teams Registry & Card Photo Resolver', () => {
  it('registers all 7 LSDF teams with exact divisions plus Festa Family and LSDF Mix', () => {
    expect(LSDF_TEAMS).toHaveLength(7);
    expect(TEAMS).toHaveLength(9);

    const byName = Object.fromEntries(TEAMS.map((t) => [t.name, t.divisions]));
    expect(byName['Cotarica Grandes']).toEqual(['Open']);
    expect(byName['Gremlins']).toEqual(['Open', 'Mixed']);
    expect(byName['Tequila Boom Boom']).toEqual(['Women']);
    expect(byName['Tequila Boom Lady']).toEqual(['Women']);
    expect(byName['Cota King']).toEqual(['Open']);
    expect(byName['Cotequila']).toEqual(['Mixed']);
    expect(byName['Bronx In Love']).toEqual(['Mixed']);
    expect(byName['LSDF Mix']).toEqual(['Open', 'Women', 'Mixed']);

    expect(getTeamById('cotarica').id).toBe('cotarica-grandes');
    expect(getTeamById('bronx-in-love').shortName).toBe('BRONX');
  });

  it('keeps the Festa Family players on their own cards only', () => {
    const name = (id: string) => resolveCardArt(getTeamById(id), 'layout_d', 'x', TEAMS).playerName;
    expect(name('festa-family')).toBe('Giacomo');
    expect(name('cotarica-grandes')).toBeUndefined();
    expect(name('lsdf-mix')).toBeUndefined();
    expect(getTeamById('lsdf-mix').mixFromTeamIds).not.toContain('festa-family');
  });

  it('resolves single and multi-photo custom team art deterministically by cardUid', () => {
    const customTeam: TeamConfig = {
      id: 'test-cota',
      name: 'Test Cota',
      shortName: 'COTA',
      city: 'Rimini',
      association: 'Libera Società del Frisbee',
      divisions: ['Open'],
      tagline: 'Test',
      colors: {
        primary: '#dc2626',
        secondary: '#1e293b',
        accent: '#fbbf24',
        discBg: '#ffffff',
        discText: '#000000',
      },
      cardArt: {
        huck: './teams/test/huck.jpg',
        backhand: [
          './teams/test/bh-1.jpg',
          './teams/test/bh-2.jpg',
          './teams/test/bh-3.jpg',
        ],
      },
    };

    const single = resolveCardArt(customTeam, 'huck', 'off_huck_1', [customTeam]);
    expect(single.isCustom).toBe(true);
    expect(single.src).toBe('./teams/test/huck.jpg');
    expect(single.badgeLabel).toBe('COTA');

    // Deterministic across repeated calls for same cardUid
    const a1 = resolveCardArt(customTeam, 'backhand', 'off_backhand_1', [customTeam]);
    const a2 = resolveCardArt(customTeam, 'backhand', 'off_backhand_1', [customTeam]);
    expect(a1.src).toBe(a2.src);

    // Different copies in the deck can pick different shots
    const picked = new Set(
      [1, 2, 3, 4, 5, 6].map(
        (i) => resolveCardArt(customTeam, 'backhand', `off_backhand_${i}`, [customTeam]).src,
      ),
    );
    expect(picked.size).toBeGreaterThan(1);

    // Fallback to default photo when card has no custom photo
    const fallback = resolveCardArt(customTeam, 'layout_d', 'def_layout_d_1', [customTeam]);
    expect(fallback.isCustom).toBe(false);
    expect(fallback.src).toBe('./cards/default/layout_d.jpg');
    expect(countTeamCustomCards(customTeam, [customTeam])).toBe(2);
  });

  it('resolves LSDF Mix photos from source teams with source team badge and falls back cleanly', () => {
    const teamA: TeamConfig = {
      ...getTeamById('cotarica-grandes'),
      cardArt: { huck: './teams/cotarica-grandes/cards/huck.jpg' },
    };
    const teamB: TeamConfig = {
      ...getTeamById('tequila-boom-boom'),
      cardArt: {
        huck: './teams/tequila-boom-boom/cards/huck.jpg',
        layout_d: './teams/tequila-boom-boom/cards/layout_d.jpg',
      },
    };
    const mix = getTeamById('lsdf-mix');
    const registry = [teamA, teamB, mix];

    // layout_d only exists on Tequila Boom Boom -> Mix must pick it and show TBB badge
    const layoutResolved = resolveCardArt(mix, 'layout_d', 'def_layout_d_1', registry);
    expect(layoutResolved.isCustom).toBe(true);
    expect(layoutResolved.src).toBe('./teams/tequila-boom-boom/cards/layout_d.jpg');
    expect(layoutResolved.badgeLabel).toBe('TBB');
    expect(layoutResolved.badgeColor).toBe(teamB.colors.primary);

    // huck exists on both -> copies distribute across COTA and TBB
    const huckSources = new Set(
      [1, 2, 3, 4, 5, 6].map(
        (i) => resolveCardArt(mix, 'huck', `off_huck_${i}`, registry).badgeLabel,
      ),
    );
    expect(huckSources.has('COTA') || huckSources.has('TBB')).toBe(true);

    // forehand has no custom photo anywhere -> Mix falls back to default photo
    const defaultRes = resolveCardArt(mix, 'forehand', 'off_forehand_1', registry);
    expect(defaultRes.isCustom).toBe(false);
    expect(defaultRes.src).toBe('./cards/default/forehand.jpg');
    expect(defaultRes.badgeLabel).toBe('LSDF');

    expect(countTeamCustomCards(mix, registry)).toBe(2);
  });

  it('propagates playerName on single teams and through LSDF Mix', () => {
    const cotaWithPlayer: TeamConfig = {
      ...getTeamById('cotarica-grandes'),
      cardArt: {
        backhand_d: {
          src: './teams/cotarica-grandes/cards/backhand_d_fanto.jpg',
          playerName: 'Fanto',
        },
      },
    };
    const mix = getTeamById('lsdf-mix');
    const registry = [cotaWithPlayer, mix];

    const direct = resolveCardArt(cotaWithPlayer, 'backhand_d', 'def_backhand_d_1', registry);
    expect(direct.isCustom).toBe(true);
    expect(direct.playerName).toBe('Fanto');
    expect(direct.badgeLabel).toBe('COTA');

    const viaMix = resolveCardArt(mix, 'backhand_d', 'def_backhand_d_1', registry);
    expect(viaMix.isCustom).toBe(true);
    expect(viaMix.playerName).toBe('Fanto');
    expect(viaMix.badgeLabel).toBe('COTA');
    expect(viaMix.src).toBe('./teams/cotarica-grandes/cards/backhand_d_fanto.jpg');
  });
});
