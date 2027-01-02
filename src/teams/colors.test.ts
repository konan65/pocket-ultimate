import { describe, expect, it } from 'vitest';
import { contrastRatio, deriveTeamColors } from './colors';

describe('deriveTeamColors', () => {
  it('keeps the two chosen colours and uses the second as accent', () => {
    expect(deriveTeamColors('#dc2626', '#ffffff')).toMatchObject({
      primary: '#dc2626',
      secondary: '#ffffff',
      accent: '#ffffff',
    });
  });

  it('picks an accent that stands out when the two colours are the same', () => {
    expect(deriveTeamColors('#4a044e', '#4a044e').accent).toBe('#ffffff');
    expect(deriveTeamColors('#ffff00', '#ffff00').accent).toBe('#0f172a');
  });

  it('always gives valid colours and readable text on the disc', () => {
    const levels = ['00', '55', 'aa', 'ff'];
    for (const r of levels) for (const g of levels) for (const b of levels) {
      const colors = deriveTeamColors(`#${r}${g}${b}`, '#1e293b');
      for (const value of Object.values(colors)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrastRatio(colors.discText, colors.discBg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
