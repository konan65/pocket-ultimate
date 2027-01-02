import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST } from '../engine/cards';
import { buildManifestObject, getTeamById, parseTeamsManifest, resolveCardArt, type TeamConfig } from '../teams';
import type { CardTypeId } from '../engine/types';
import { assignCards, shuffledCards } from './deal';
import { dropRepeats, tilesOf, type Face } from './detect';

const face = (x: number, size: number, score: number): Face => ({ x, y: 50, size, roll: 0, score });

describe('ricerca dei volti', () => {
  it('copre tutta la foto senza moltiplicare i riquadri su quelle grandi', () => {
    for (const [w, h] of [[960, 640], [4096, 2731], [640, 960], [150, 100]]) {
      const tiles = tilesOf(w, h);
      expect(tiles.length).toBeLessThan(200);
      const side = Math.min(...tiles.map((t) => t.side));
      const small = tiles.filter((t) => t.side === side);
      for (const [x, y] of [[0, 0], [w, h], [w / 2, h / 2], [w * 0.31, h * 0.77]]) {
        expect(small.some((t) => x >= t.x && x <= t.x + side && y >= t.y && y <= t.y + side)).toBe(true);
      }
    }
  });

  it('tiene una volta sola lo stesso volto, il più sicuro', () => {
    expect(dropRepeats([face(100, 20, 0.6), face(103, 22, 0.9), face(140, 20, 0.7)])).toEqual([
      face(103, 22, 0.9),
      face(140, 20, 0.7),
    ]);
  });
});

describe('carte ai volti', () => {
  const deck = shuffledCards();
  const face = (use = true, ...cards: CardTypeId[]) => ({ use, cards });

  it('chi non sceglie riceve le carte libere, senza toccare le scelte degli altri', () => {
    const hands = assignCards([face(true, 'huck'), face(), face(false), face()], deck, (c) => (c === 'blade' ? 1 : 0));
    expect(hands[0]).toEqual(['huck']);
    expect(hands[2]).toEqual([]);
    expect([...hands[1], ...hands[3]].sort()).toEqual(deck.filter((c) => c !== 'huck' && c !== 'blade').sort());
    expect(Math.abs(hands[1].length - hands[3].length)).toBeLessThanOrEqual(1);
  });

  it('con più volti che carte ognuno ne ha una e compare nel mazzo', () => {
    const hands = assignCards(Array.from({ length: 59 }, () => face()), deck);
    expect(hands.every((h) => h.length === 1)).toBe(true);
    for (const { id, quantity } of [...ALL_OFFENSE_CARD_LIST, ...ALL_DEFENSE_CARD_LIST]) {
      const n = hands.filter((h) => h[0] === id).length;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(quantity);
      const team = { ...getTeamById('cotarica-grandes'), cardArt: { [id]: Array.from({ length: n }, (_, k) => `./${k}.jpg`) } };
      const seen = new Set(Array.from({ length: quantity }, (_, k) => resolveCardArt(team, id, `x_${id}_${k + 1}`, [team]).src));
      expect(seen.size).toBe(n);
    }
  });

  it('un volto resta un volto dopo il salvataggio e nella Mix', () => {
    const team: TeamConfig = {
      ...getTeamById('cotarica-grandes'),
      cardArt: { huck: [{ src: './teams/x/a.png', playerName: 'Ada', face: true }], blade: './teams/x/b.jpg' },
    };
    const [saved] = parseTeamsManifest(JSON.parse(JSON.stringify(buildManifestObject([team]))))!;
    const mix: TeamConfig = { ...getTeamById('lsdf-mix'), mixFromTeamIds: [saved.id] };
    for (const t of [saved, mix]) {
      expect(resolveCardArt(t, 'huck', 'u1', [saved, mix])).toMatchObject({ face: true, playerName: 'Ada' });
      expect(resolveCardArt(t, 'blade', 'u1', [saved, mix]).face).toBeUndefined();
    }
  });
});

it('la libreria dei volti non manda dati a nessuno', () => {
  // Dalla 1.0 MediaPipe invia metriche a Google: prima di aggiornarla serve il consenso di chi la usa
  const code = readFileSync('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs', 'utf8');
  expect(code).not.toMatch(/googleapis\.com\/v\d|play\.google\.com/);
});
