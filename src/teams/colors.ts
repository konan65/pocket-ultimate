import type { TeamColors } from './types';

const toRgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]): string =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (from: string, to: string, amount: number): string => {
  const target = toRgb(to);
  return toHex(toRgb(from).map((v, i) => v + (target[i] - v) * amount));
};

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

/** Contrasto WCAG tra due colori `#rrggbb`, da 1 a 21 */
export function contrastRatio(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const WHITE = '#ffffff';
const INK = '#0f172a';
/** Sotto questa soglia i due colori sembrano uguali sulle carte */
const MIN_ACCENT_CONTRAST = 1.25;
const MIN_TEXT_CONTRAST = 4.5;

/**
 * L’admin sceglie solo i due colori della squadra (`#rrggbb`): accento e disco si calcolano
 * da quelli, sempre leggibili.
 */
export function deriveTeamColors(primary: string, secondary: string): TeamColors {
  const accent =
    contrastRatio(primary, secondary) >= MIN_ACCENT_CONTRAST
      ? secondary
      : contrastRatio(primary, WHITE) >= contrastRatio(primary, INK)
        ? WHITE
        : INK;
  const discBg = mix(primary, WHITE, 0.92);
  let discText = primary;
  for (let k = 0.1; contrastRatio(discText, discBg) < MIN_TEXT_CONTRAST && k < 1; k += 0.1) {
    discText = mix(primary, INK, k);
  }
  return { primary, secondary, accent, discBg, discText };
}
