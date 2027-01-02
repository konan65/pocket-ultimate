import { describe, expect, it } from 'vitest';
import {
  configForNextGame,
  currentGame,
  isSeries,
  recordGameWin,
  seriesInfo,
  seriesWinner,
  withFormat,
} from './series';
import type { LobbyConfig } from './types';

const base: LobbyConfig = { scoreLimit: 3, teamIds: ['a', 'b'] };

describe('serie al meglio delle 3', () => {
  it('la partita singola non ha una serie', () => {
    const single = withFormat(base, 1);
    expect(isSeries(single)).toBe(false);
    expect(seriesInfo(single)).toBeNull();
    expect(recordGameWin(single, 0)).toBe(single);
    expect(seriesWinner(single)).toBeNull();
  });

  it('parte da 0-0 alla partita 1', () => {
    const series = withFormat(base, 3);
    expect(isSeries(series)).toBe(true);
    expect(series.series?.wins).toEqual([0, 0]);
    expect(currentGame(series)).toBe(1);
  });

  it('chiude con due vittorie e non muta la configurazione precedente', () => {
    const start = withFormat(base, 3);
    const one = recordGameWin(start, 0);
    expect(start.series?.wins).toEqual([0, 0]);
    expect(one.series?.wins).toEqual([1, 0]);
    expect(seriesWinner(one)).toBeNull();
    expect(currentGame(one)).toBe(2);

    const two = recordGameWin(one, 1);
    expect(two.series?.wins).toEqual([1, 1]);
    expect(seriesWinner(two)).toBeNull();
    expect(currentGame(two)).toBe(3);

    const done = recordGameWin(two, 1);
    expect(seriesWinner(done)).toBe(1);
    expect(seriesInfo(done)?.winner).toBe(1);
  });

  it('"Prossima partita" tiene i punteggi, "Rivincita" riparte da 0-0', () => {
    const open = recordGameWin(withFormat(base, 3), 0);
    expect(configForNextGame(open)).toBe(open);

    const closed = recordGameWin(open, 0);
    expect(seriesWinner(closed)).toBe(0);
    expect(configForNextGame(closed).series?.wins).toEqual([0, 0]);
  });
});
