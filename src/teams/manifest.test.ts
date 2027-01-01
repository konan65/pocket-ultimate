import { describe, expect, it } from 'vitest';
import rawManifest from '../../public/teams/manifest.json';
import {
  normalizeCardArtEntries,
  parseTeamsManifest,
  resolveTeamsAtCommit,
  serializeTeamsManifest,
} from './manifest';

describe('teams manifest parser & serializer', () => {
  it('parses public/teams/manifest.json cleanly with all 9 teams', () => {
    const parsed = parseTeamsManifest(rawManifest);

    expect(parsed).not.toBeNull();
    expect(parsed).toHaveLength(9);
    expect(parsed!.map((t) => t.id)).toEqual([
      'cotarica-grandes',
      'gremlins',
      'tequila-boom-boom',
      'tequila-boom-lady',
      'cota-king',
      'cotequila',
      'bronx-in-love',
      'festa-family',
      'lsdf-mix',
    ]);

    const mix = parsed!.find((t) => t.id === 'lsdf-mix');
    expect(mix?.isMixTeam).toBe(true);
    expect(mix?.logo).toBe('./teams/lsdf-mix/logo.png');
    expect(mix?.mixFromTeamIds).toHaveLength(7);
  });

  it('normalizes string, object with playerName, and array cardArt entries', () => {
    expect(normalizeCardArtEntries('./teams/a/huck.jpg')).toEqual([
      { src: './teams/a/huck.jpg' },
    ]);
    expect(
      normalizeCardArtEntries({ src: ' ./teams/a/d.jpg ', playerName: ' Fanto ' }),
    ).toEqual([{ src: './teams/a/d.jpg', playerName: 'Fanto' }]);
    expect(
      normalizeCardArtEntries([
        './teams/a/1.jpg',
        { src: './teams/a/2.jpg', playerName: 'Giò #14' },
        { src: '   ', playerName: 'Vuoto' },
      ]),
    ).toEqual([
      { src: './teams/a/1.jpg' },
      { src: './teams/a/2.jpg', playerName: 'Giò #14' },
    ]);
  });

  it('rejects malformed manifests or duplicate team IDs', () => {
    expect(parseTeamsManifest(null)).toBeNull();
    expect(parseTeamsManifest({ teams: [] })).toBeNull();
    expect(
      parseTeamsManifest({
        version: 1,
        teams: [
          {
            id: 'dup',
            name: 'A',
            shortName: 'A',
            colors: { primary: '#000', secondary: '#fff' },
          },
          {
            id: 'dup',
            name: 'B',
            shortName: 'B',
            colors: { primary: '#000', secondary: '#fff' },
          },
        ],
      }),
    ).toBeNull();
  });

  it('round-trips serialized manifest preserving player names', () => {
    const parsed = parseTeamsManifest(rawManifest)!;
    parsed[0].cardArt = {
      backhand_d: [
        {
          src: './teams/cotarica-grandes/cards/backhand_d-fanto-1.jpg',
          playerName: 'Fanto',
        },
      ],
    };

    const serialized = serializeTeamsManifest(parsed);
    expect(serialized.endsWith('\n')).toBe(true);
    const reparsed = parseTeamsManifest(JSON.parse(serialized))!;
    expect(normalizeCardArtEntries(reparsed[0].cardArt?.backhand_d)).toEqual([
      {
        src: './teams/cotarica-grandes/cards/backhand_d-fanto-1.jpg',
        playerName: 'Fanto',
      },
    ]);
  });

  it('rewrites ./teams/... paths to immutable raw commit URLs and leaves external/default URLs untouched', () => {
    const parsed = parseTeamsManifest(rawManifest)!;
    parsed[0].logo = './teams/cotarica-grandes/logo-1.png';
    parsed[0].cardArt = {
      huck: [
        { src: './teams/cotarica-grandes/cards/huck-1.jpg', playerName: 'Giò' },
        { src: 'https://cdn.example.com/ext.jpg' },
        { src: './cards/default/huck.jpg' },
      ],
    };

    const resolved = resolveTeamsAtCommit(parsed, 'konan65', 'pocket-ultimate', 'abc1234');
    expect(resolved[0].logo).toBe(
      'https://raw.githubusercontent.com/konan65/pocket-ultimate/abc1234/public/teams/cotarica-grandes/logo-1.png',
    );
    expect(normalizeCardArtEntries(resolved[0].cardArt?.huck)).toEqual([
      {
        src: 'https://raw.githubusercontent.com/konan65/pocket-ultimate/abc1234/public/teams/cotarica-grandes/cards/huck-1.jpg',
        playerName: 'Giò',
      },
      { src: 'https://cdn.example.com/ext.jpg' },
      { src: './cards/default/huck.jpg' },
    ]);
    // Original not mutated
    expect(parsed[0].logo).toBe('./teams/cotarica-grandes/logo-1.png');
  });
});
