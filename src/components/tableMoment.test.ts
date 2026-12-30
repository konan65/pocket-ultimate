import { expect, it } from 'vitest';
import type { PublicPlayerView } from '../engine/types';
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
    reason: 'Blade D ha fermato Blade: dado 3, serviva 5',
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
    reason: 'Travel ha annullato Huck',
    good: true,
  });
  expect(describeMoment(view({ outcome: 'complete', offenseCard: 'blade' }), teams)).toBeNull();
});
