import { describe, expect, it } from 'vitest';
import { TEAMS } from './index';
import { mergeTeams } from './published';

describe('mergeTeams', () => {
  it('keeps saved teams, adds new ones from the site and leaves out the deleted ones', () => {
    const [cotarica, gremlins, tbb] = TEAMS;
    const mix = TEAMS.find((t) => t.isMixTeam)!;
    const saved = [{ ...cotarica, name: 'Cambiata' }, mix];
    const merged = mergeTeams(saved, [cotarica, gremlins, tbb, mix], [tbb.id]);
    expect(merged.map((t) => t.id)).toEqual([cotarica.id, gremlins.id, mix.id]);
    expect(merged[0].name).toBe('Cambiata');
  });
});
