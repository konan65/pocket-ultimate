import { expect, it } from 'vitest';
import type { PublicPlayerView } from '../engine/types';
import { describeThrow } from './gameText';
import { describeMoment } from './tableMoment';

const teams = [{ id: 'a', name: 'Rimini' }, { id: 'b', name: 'Bologna' }] as never;
const view = (last: object, over: object = {}) =>
  ({
    phase: 'OFFENSE_PLAY',
    attacker: 0,
    myIndex: 0,
    trapped: false,
    log: [{ type: 'turnover' }],
    lastClash: { dc: 2 },
    lastResolution: last,
    ...over,
  }) as unknown as PublicPlayerView;

it('says who has the disc after a turnover, and why', () => {
  const stopped = { outcome: 'turnover', offenseCard: 'blade', defenseCard: 'blade_d', roll: 3, needed: 5 };
  expect(describeMoment(view(stopped), teams)).toMatchObject({
    title: 'Turnover!',
    effect: 'Il disco è tuo: ora attacchi!',
    reason: 'D sulla lama ha fermato Lama: dado 3, serviva 5',
    good: true,
  });
  expect(describeMoment(view(stopped, { myIndex: 1 }), teams)).toMatchObject({
    effect: 'Il disco passa a Rimini: ora difendi',
    good: false,
  });
});

it('tells a cancelled throw from a turnover, and stays quiet otherwise', () => {
  const cancelled = { outcome: 'cancelled', offenseCard: 'huck', defenseCard: 'travel' };
  expect(describeMoment(view(cancelled, { myIndex: 1 }), teams)).toMatchObject({
    effect: 'Rimini deve giocare un’altra carta',
    reason: 'Travel ha annullato Sparone',
    good: true,
  });
  expect(describeMoment(view({ outcome: 'complete', offenseCard: 'blade' }), teams)).toBeNull();
});

it('tells what a throw can lead to, for both players', () => {
  const huck = view({}, { discZone: 1, attacker: 0, pendingNeededRoll: null });
  expect(describeThrow(huck, 'huck')).toMatchObject({
    title: 'Sparone: dritto in meta!',
    needs: 'Fai meta con 4 o più al dado',
  });
  expect(describeThrow({ ...huck, myIndex: 1 }, 'huck').needs).toBe('Segnano con 4 o più al dado');
  expect(describeThrow(huck, 'backhand')).toMatchObject({
    title: 'Rovescio: avanzi di una zona',
    miss: null,
  });
  expect(describeThrow({ ...huck, discZone: 2 }, 'blade').title).toBe('Lama: puoi segnare!');
});

it('announces the free throw after a Break gets through', () => {
  const broke = { outcome: 'complete', offenseCard: 'break_backhand' };
  expect(describeMoment(view(broke, { freeThrowActive: true }), teams)).toMatchObject({
    title: 'Buco riuscito!',
    effect: 'Free Throw: il prossimo lancio è gratis',
    good: true,
  });
  expect(describeMoment(view(broke, { freeThrowActive: true, myIndex: 1 }), teams)).toMatchObject({
    effect: 'Free Throw per Rimini: rispondi solo con Layout D o Travel',
    good: false,
  });
});
