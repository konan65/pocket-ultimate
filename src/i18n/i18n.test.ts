import { afterEach, describe, expect, it } from 'vitest';
import { describeCard, withTeamNames } from '../components/gameText';
import { getCardName } from '../engine/cards';
import { getLang, pick, setLang, text, tr } from './index';

afterEach(() => setLang('it'));

describe('languages', () => {
  it('reads the chosen language every time', () => {
    const goal = text('META!', 'GOAL!');
    expect([getLang(), tr('uno', 'one'), pick(goal)]).toEqual(['it', 'uno', 'META!']);
    setLang('en');
    expect([getLang(), tr('uno', 'one'), pick(goal)]).toEqual(['en', 'one', 'GOAL!']);
  });

  it('puts the team names in both languages', () => {
    const teams = [{ name: 'Rimini' }, { name: 'Bologna' }] as never;
    const message = text('Punto per Squadra 1', 'Point for Team 1');
    setLang('it');
    const it_ = withTeamNames(message, teams);
    setLang('en');
    expect(withTeamNames(message, teams)).not.toBe(it_);
    expect(withTeamNames(message, teams)).not.toMatch(/Team 1/);
    expect(it_).not.toMatch(/Squadra 1/);
  });

  it('describes cards in both languages', () => {
    const card = { deck: 'defense', card: { uid: 'x', typeId: 'layout_d' } } as never;
    const italian = describeCard(card);
    setLang('en');
    expect(describeCard(card)).not.toBe(italian);
  });

  it('uses Italian card names in IT and English names in EN', () => {
    setLang('it');
    expect(getCardName('backhand')).toBe('Rovescio');
    expect(getCardName('huck')).toBe('Sparone');
    expect(getCardName('break_backhand')).toBe('Buco di rovescio');
    expect(getCardName('sideline_trap')).toBe('Trappato linea');
    expect(getCardName('backhand_d')).toBe('D sul rovescio');
    setLang('en');
    expect(getCardName('backhand')).toBe('Backhand');
    expect(getCardName('huck')).toBe('Huck');
    expect(getCardName('break_backhand')).toBe('Break Backhand');
    expect(getCardName('sideline_trap')).toBe('Sideline Trap');
    expect(getCardName('backhand_d')).toBe('Backhand D');
  });
});
