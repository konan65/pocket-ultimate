/**
 * The paint box shared by cards and goal celebrations. Everything is drawn like Giorgio's
 * portrait: flat patches of colour, no outlines. Players come from atlases whose pixels hold
 * "material and tone" numbers, coloured here for each team.
 */
import type { TeamConfig } from '../teams';
import { getKit, type PersonColours } from './casts';
import italicUrl from './rubik-latin-900-italic.woff2';
import blackUrl from './rubik-latin-900-normal.woff2';

export type G = CanvasRenderingContext2D;
export type RGB = number[];
/** Colours of a team, ready to be painted */
export interface Kit { main: string; shorts: string; accent: string; grin?: boolean }
export interface Look extends Kit { skin: number; hair: number }

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color);
export function toKit({ id, colors }: Pick<TeamConfig, 'id' | 'colors'>): Kit {
  const own = getKit(id);
  if (own) return own;
  const primary = isHex(colors.primary) ? colors.primary.toLowerCase() : '#dc2626';
  const accent = isHex(colors.accent) ? colors.accent.toLowerCase() : '#fbbf24';
  const secondary = isHex(colors.secondary) ? colors.secondary.toLowerCase() : '#ffffff';
  return {
    // Pure black leaves no room for shadows
    main: primary === '#000000' ? '#2b2b31' : primary,
    shorts: secondary === primary ? accent : secondary,
    accent,
  };
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };
export const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mixc = (a: RGB, b: RGB, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
export const css = (c: RGB) => `rgb(${c})`;
export const shade = (h: string, k: number) => css(mixc(rgb(h), k < 0 ? [28, 6, 34] : [255, 236, 214], Math.abs(k)));
export const ramp = (h: string) => [-.58, -.36, -.15, 0, .24].map((k) => mixc(rgb(h), k < 0 ? [28, 6, 34] : [255, 236, 214], Math.abs(k)));
/** Readable text on a team colour */
export const ink = (h: string) => { const [x, y, z] = rgb(h); return x * .3 + y * .59 + z * .11 > 165 ? '#1d1030' : '#ffffff'; };
export const list = (s: string) => s.split(' ').map((h) => rgb('#' + h));
export const SKIN = [list('6b3f27 a4683f cf955f f0c394 fde3c4'), list('3d2116 65391f 8c5530 b57a4a d9a272')];
export const HAIR = [list('1c120e 3a2417 5e3b22 8a5a33 b98650'), list('15100f 2a1d18 43302a 5f463b 7d6152'), list('2a1408 4d220d 7a3614 a9501f d47a3a')];
export const WHITE = list('7f879f aeb5c9 d9dde8 f3f2f0 ffffff'), DISC = list('7d8fb5 aebcd8 d6deee f3f6fb ffffff');


export interface Atlas { w: number; d: Uint8Array }
/** `step`: distance between two numbers in the file */
export async function loadAtlas(url: string, step = 5): Promise<Atlas> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const out = new Uint8Array(d.length / 4);
  for (let i = 0; i < out.length; i += 1) out[i] = Math.round(d[i * 4] / step);
  const w = c.width;
  c.width = c.height = 0;
  return { w, d: out };
}

/** Cuts a figure out of an atlas, in the colours of `look`. */
export function colourSprite(atlas: Atlas, [x, y, w, h]: number[], look: Look, person?: PersonColours): HTMLCanvasElement {
  const pal = [...(person ? list(person.skin) : SKIN[look.skin]), ...ramp(look.main), ...WHITE, ...(person ? list(person.hair) : HAIR[look.hair]), ...(look.shorts === '#ffffff' ? WHITE : ramp(look.shorts)), ...DISC, ...list('2a120f 3a1a14 3a1a14 3a1a14 3a1a14'), ...ramp(look.accent), ...ramp(look.main)];
  const cap = ramp(person?.cap ?? look.main);
  pal.push(...cap, ...cap, ...ramp(person?.eyes ?? '#4a2c18'), ...ramp(look.accent));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!, im = g.createImageData(w, h);
  for (let r = 0; r < h; r += 1) for (let k = 0; k < w; k += 1) {
    const v = atlas.d[(y + r) * atlas.w + x + k];
    if (v) { const p = pal[v - 1], o = (r * w + k) * 4; im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
  return c;
}

export const FONT = 'PocketGoal';
let fonts: Promise<void> | null = null;
export function loadArtFont(): Promise<void> {
  fonts ??= Promise.all(
    [new FontFace(FONT, `url(${italicUrl})`, { style: 'italic' }), new FontFace(FONT, `url(${blackUrl})`)].map((f) => f.load().then((ok) => void document.fonts.add(ok))),
  ).then(() => undefined, (e) => { fonts = null; throw e; });
  return fonts;
}

// ---- arcade lettering, painted in hard bands
export function letters(g: G, s: string, x: number, y: number, size: number, k = 1, tilt = -.05, c = ['#fff6d6', '#ffe07a', '#f7b733', '#ee8a22', '#d95d1c']) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(k, k); g.font = `italic 900 ${size}px ${FONT}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const d = size * .075; g.strokeStyle = '#1d1030'; g.fillStyle = '#1d1030'; g.lineWidth = size * .17; for (let i = 6; i >= 0; i--) { g.strokeText(s, d * i / 6, d * i / 6 * 1.5); }
  g.strokeStyle = '#ffffff'; g.lineWidth = size * .055; g.strokeText(s, 0, 0);
  const f = g.createLinearGradient(0, -size * .74, 0, 0); c.forEach((v, i) => { f.addColorStop(i / c.length, v); f.addColorStop(Math.min(1, (i + 1) / c.length - .001), v); }); g.fillStyle = f; g.fillText(s, 0, 0); g.restore();
}
