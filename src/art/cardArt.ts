/** The picture of each card, for teams that have no photo of their own. */
import { DEFENSE_CARDS } from '../engine/cards';
import type { CardTypeId } from '../engine/types';
import { FONT, colourSprite, letters, loadArtFont, loadAtlas, rnd, shade, type Atlas, type G, type Kit, type Look } from './paint';
import type { Cast } from './casts';
import atlasUrl from './cards.webp';
import rawAtlas from './cards.json';

/** Someone's photo in place of the drawn player */
export interface PhotoPlayer { sticker: { canvas: HTMLCanvasElement; cutBottom: boolean }; place: { scale: number; dx: number; dy: number }; name: string }

type Figure = CardTypeId | 'mark';
type Point = [number, number];
/** b: place in the atlas and offset; f: the part that must be seen; a: hands, disc, head */
interface Entry { b: number[]; f: number[]; a: Point[] }
const atlas = rawAtlas as unknown as Record<Figure | `disc${number}`, Entry>;

let index: Atlas | null = null;
let loading: Promise<void> | null = null;
/** Downloads once; can be called again after a failure. */
export function loadCardArt(): Promise<void> {
  loading ??= Promise.all([loadAtlas(atlasUrl), loadArtFont()]).then(
    ([a]) => { index = a; },
    (e) => { loading = null; throw e; },
  );
  return loading;
}
/** Same, with the players of a team that has its own */
const castIndex = new Map<Cast, Atlas>();
export async function loadTeamCardArt(cast?: Cast): Promise<void> {
  const own = cast && !castIndex.has(cast) ? loadAtlas(cast.url, 3).then((a) => void castIndex.set(cast, a)) : null;
  await Promise.all([loadCardArt(), own]);
}
export const isCardArtReady = (cast?: Cast): boolean => index !== null && (!cast || castIndex.has(cast));

/** Enough for two hands and the table; the oldest go first */
const MAX_SPRITES = 28;
const cache = new Map<string, HTMLCanvasElement>();
function sprite(n: Figure | `disc${number}`, look: Look): HTMLCanvasElement {
  const key = `${n}${look.main}${look.shorts}${look.accent}${look.skin}${look.hair}`;
  const known = cache.get(key);
  if (known) return known;
  if (cache.size >= MAX_SPRITES) cache.delete(cache.keys().next().value!);
  const c = colourSprite(index!, atlas[n].b, look);
  cache.set(key, c);
  return c;
}
function castSprite(cast: Cast, n: CardTypeId, look: Look): HTMLCanvasElement {
  const key = `${cast.url}${n}${look.main}${look.shorts}${look.accent}`;
  const known = cache.get(key);
  if (known) return known;
  if (cache.size >= MAX_SPRITES) cache.delete(cache.keys().next().value!);
  const c = colourSprite(castIndex.get(cast)!, (cast.entries as Record<CardTypeId, Entry>)[n].b, look, cast.who?.people[cast.who.cards[n]]);
  cache.set(key, c);
  return c;
}
function fig(g: G, n: Figure, look: Look, dx = 0, dy = 0, s = 1): void { const b = atlas[n].b; g.drawImage(sprite(n, look), dx + b[4] * s, dy + b[5] * s, b[2] * s, b[3] * s); }
function disc(g: G, i: number, x: number, y: number, s: number, look: Look, rot = 0): void { const b = atlas[`disc${i}`].b; g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.drawImage(sprite(`disc${i}`, look), b[4], b[5]); g.restore(); }
// painted arrow along a curve: dark edge, colour, light side
function arrow(g: G, p: Point[], w: number, col: string, { head = true, tail = .15 } = {}): void {
  const at = (t: number) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); }, N = 36, A: number[][] = [], B: number[][] = [], end = head ? .84 : 1;
  for (let i = 0; i <= N; i++) { const t = i / N * end, a = at(Math.max(0, t - .01)), b = at(t + .01), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], c = at(t), k = w * (tail + (1 - tail) * t / end) / 2; A.push([c[0] + n[0] * k, c[1] + n[1] * k]); B.unshift([c[0] - n[0] * k, c[1] - n[1] * k]); }
  if (head) { const a = at(end - .02), b = at(end), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]]; A.push([b[0] + n[0] * w * 1.15, b[1] + n[1] * w * 1.15], [b[0] + d[0] * w * 1.75, b[1] + d[1] * w * 1.75], [b[0] - n[0] * w * 1.15, b[1] - n[1] * w * 1.15]); }
  const path = () => { g.beginPath(); [...A, ...B].forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); };
  g.lineJoin = 'round'; path(); g.strokeStyle = '#1d1030'; g.lineWidth = w * .42; g.stroke(); g.fillStyle = col; g.fill();
  g.save(); path(); g.clip(); g.beginPath(); for (let i = 0; i <= N; i++) { const c = at(i / N * end); if (i) g.lineTo(c[0], c[1]); else g.moveTo(c[0], c[1]); } g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = w * .2; g.stroke(); g.restore();
}
function burst(g: G, x: number, y: number, r: number, seed = 1, cols = ['#1d1030', '#f7b733', '#fff6d6']) { cols.forEach((c, j) => { const R = r * [1.16, 1, .6][j]; g.fillStyle = c; g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + seed, k = i % 2 ? .56 : .84 + rnd(i + seed) * .3; g.lineTo(x + Math.cos(a) * R * k, y + Math.sin(a) * R * k); } g.fill(); }); }
function blob(g: G, x: number, y: number, rx: number, ry: number, seed: number, col: string): void { g.fillStyle = col; g.beginPath(); const n = 11, p: number[][] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = .92 + rnd(seed + i) * .16; p.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); } for (let i = 0; i <= n; i++) { const a = p[i % n], b = p[(i + 1) % n]; if (i) g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); else g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } g.fill(); }
/** A throw and the defenses that stop it share the same colour. */
const HUE: Record<string, string> = { backhand: '#f08a2c', forehand: '#17a398', hammer: '#f2bd2b', scoober: '#e8659c', blade: '#6cb33e', break_backhand: '#e2563c', break_forehand: '#7d5fd0', huck: '#2f9fdc', break_huck: '#2f9fdc', special: '#3d4f9f' };
const family = (n: string) => HUE[n] ? n : HUE[n.replace(/^lockdown_/, '').replace(/_d$/, '')] ? n.replace(/^lockdown_/, '').replace(/_d$/, '') : 'special';
/** Skin and hair of who is on each card */
const LOOK: Record<CardTypeId, [number, number]> = { backhand: [0, 0], forehand: [0, 2], hammer: [1, 1], scoober: [1, 1], break_backhand: [1, 1], break_forehand: [0, 0], blade: [0, 0], huck: [0, 0], break_huck: [1, 1], backhand_d: [0, 2], forehand_d: [1, 1], hammer_d: [0, 2], scoober_d: [0, 0], blade_d: [1, 1], break_backhand_d: [0, 0], break_forehand_d: [0, 2], lockdown_backhand_d: [1, 1], lockdown_forehand_d: [0, 0], travel: [0, 0], reset: [1, 1], stall_out: [0, 0], sideline_trap: [1, 1], layout_d: [0, 0] };
const RIVAL: Look = { main: '#44546f', shorts: '#2a3650', accent: '#d9dde8', skin: 0, hair: 1 };
/** What must stay in the picture whatever its shape: extra room around the player, or a box */
const PAD: Partial<Record<CardTypeId, number[]>> = { hammer: [40, 10, 200, 0], scoober: [230, 60, 40, 0], backhand: [150, 20, 30, 0], forehand: [30, 20, 130, 0], blade: [30, 20, 60, 0], huck: [20, 40, 250, 0], break_huck: [0, 60, 90, 0], break_backhand: [0, 30, 50, 0], break_forehand: [50, 30, 0, 0], reset: [40, 40, 110, 0], travel: [110, 10, 110, 0], stall_out: [0, 30, 0, 40], hammer_d: [60, 130, 0, 0], scoober_d: [0, 120, 90, 0], blade_d: [90, 10, 90, 0], backhand_d: [0, 20, 110, 0], forehand_d: [110, 20, 0, 0], lockdown_backhand_d: [40, 20, 120, 0], lockdown_forehand_d: [120, 20, 40, 0], layout_d: [0, 60, 80, 40] };
const BOX: Partial<Record<CardTypeId, number[]>> = { break_backhand: [300, 200, 950, 800], break_forehand: [50, 200, 700, 800], break_huck: [60, 40, 960, 700], break_backhand_d: [250, 320, 850, 900], break_forehand_d: [150, 320, 750, 900], travel: [270, 130, 730, 680], reset: [270, 95, 840, 640] };
/** Paints a card for the exact shape it is shown in. */
export function drawCard(g: G, w: number, h: number, n: CardTypeId, kit: Kit, cast?: Cast, photo?: PhotoPlayer): void {
  const D = cast ? (cast.entries as Record<CardTypeId, Entry>)[n] : atlas[n], L: Look = { ...kit, skin: LOOK[n][0], hair: LOOK[n][1] }, [R, Lf, Dc, Hd] = D.a, def = n in DEFENSE_CARDS, hue = HUE[family(n)], p = PAD[n] || [0, 0, 0, 0];
  const [x0, y0, x1, y1] = BOX[n] || [D.f[0] - p[0] - 14, D.f[1] - p[1] - 14, D.f[2] + p[2] + 14, D.f[3] + p[3]], tilt = !photo && n === 'layout_d' && w / h < 1 ? .72 : 0, len = x1 - x0, hgt = y1 - y0, s = Math.min(w / (len * Math.cos(tilt) + hgt * Math.sin(tilt) * .6), h / (len * Math.sin(tilt) + hgt * Math.cos(tilt))), cx = (x0 + x1) / 2, cy = tilt ? (y0 + y1) / 2 : w / h < (x1 - x0) / (y1 - y0) ? (y0 + y1) / 2 + Math.min(120, (h / s - (y1 - y0)) * .22) : (y0 + y1) / 2;
  g.save(); g.scale(s, s); g.translate(w / s / 2 - cx, h / s / 2 - cy); const X0 = cx - w / s / 2, X1 = cx + w / s / 2, Y0 = cy - h / s / 2, Y1 = cy + h / s / 2, hx = Hd[0], hy = Hd[1] + 130;
  // backdrop: sunny for throws, deep for defense
  const base = def ? shade(hue, -.5) : hue; g.fillStyle = base; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + .1; g.fillStyle = def ? shade(hue, -.36) : shade(hue, i % 2 ? .22 : -.1); if (def && i % 2) continue; g.beginPath(); g.moveTo(hx, hy); g.arc(hx, hy, 1600, a, a + .393); g.fill(); }
  const G = 905; g.fillStyle = def ? shade(hue, -.7) : '#b98f5c'; g.beginPath(); g.moveTo(X0, 846); for (let x = X0; x <= X1 + 30; x += 30) g.lineTo(x, 846 + Math.sin(x * .013) * 7); g.lineTo(X1 + 30, Y1 + 9); g.lineTo(X0, Y1 + 9); g.fill(); g.fillStyle = def ? shade(hue, -.6) : '#ecd09c'; g.beginPath(); g.moveTo(X0, 862); for (let x = X0; x <= X1 + 30; x += 30) g.lineTo(x, 862 + Math.sin(x * .011 + 2) * 7); g.lineTo(X1 + 30, Y1 + 9); g.lineTo(X0, Y1 + 9); g.fill();
  if (n !== 'layout_d') { blob(g, hx, hy + 20, 262, 300, 4, def ? shade(hue, -.12) : shade(hue, .55)); blob(g, hx, hy + 20, 214, 250, 9, def ? shade(hue, .12) : '#fff3d6'); }
  g.fillStyle = def ? 'rgba(10,4,24,.4)' : 'rgba(94,58,32,.4)'; if (n !== 'layout_d') { g.beginPath(); g.ellipse(500, G, 170, 15, 0, 0, 7); g.fill(); }
  const Y = '#ffd23f', W = 34, O = '#ffffff', mark = (dx: number, dy: number, k: number, flip = false) => { g.save(); if (flip) { g.translate(1000 + dx, 0); g.scale(-1, 1); fig(g, 'mark', RIVAL, 0, dy, k); } else fig(g, 'mark', RIVAL, dx, dy, k); g.restore(); };
  const own = () => {
    const { canvas: c, cutBottom } = photo!.sticker, { scale, dx, dy } = photo!.place, top = Math.max(Y0 + 24, Math.min(D.f[1], 170)), foot = cutBottom ? Y1 + 20 : Math.min(Y1 - 10, 920);
    const k0 = Math.min((foot - top) / c.height, (X1 - X0) * .92 / c.width), k = k0 * scale;
    // Grows around the face, and a body cut by the photo never ends in mid-air
    const y = foot - c.height * k0 * .85 - c.height * k * .15 + dy;
    g.drawImage(c, cx - c.width * k / 2 + dx, cutBottom ? Math.max(y, Y1 + 20 - c.height * k) : y, c.width * k, c.height * k);
  };
  const me = () => { if (photo) own(); else if (cast) { const b = D.b; g.drawImage(castSprite(cast, n, L), b[4], b[5]); } else fig(g, n, L); };
  if (tilt) { g.translate(cx, cy); g.rotate(-tilt); g.translate(-cx, -cy); }
  switch (n) {
    case 'backhand': arrow(g, [[Dc[0], Dc[1]], [Dc[0] - 20, 250], [470, 150], [310, 300]], W, Y); me(); break;
    case 'forehand': arrow(g, [[Dc[0], Dc[1]], [Dc[0], 190], [520, 110], [740, 330]], W, Y); me(); break;
    case 'hammer': arrow(g, [[Dc[0] + 10, Dc[1]], [560, 40], [790, 130], [745, 600]], W, Y); me(); break;
    case 'scoober': arrow(g, [[Dc[0], Dc[1]], [Dc[0] - 40, 80], [330, 90], [300, 520]], W, Y); me(); break;
    case 'blade': me(); arrow(g, [[Dc[0] - 4, Dc[1] + 50], [Dc[0] - 40, 420], [Dc[0] - 40, 540], [Dc[0] + 30, 700]], W * .8, Y); break;
    case 'huck': arrow(g, [[R[0], R[1]], [520, 90], [700, 90], [800, 330]], W * 1.15, Y, { tail: .05 }); if (photo) { disc(g, 2, 775, 440, .72, L, .35); me(); } else { me(); disc(g, 2, 775, 440, .72, L, .35); } break;
    case 'break_backhand': mark(330, 60, .92); me(); arrow(g, [[Dc[0] + 20, Dc[1]], [930, 700], [960, 420], [860, 250]], W, Y); break;
    case 'break_forehand': mark(-330, 60, .92, true); me(); arrow(g, [[Dc[0] - 20, Dc[1]], [70, 700], [40, 420], [140, 250]], W, Y); break;
    case 'break_huck': mark(280, 80, .9); arrow(g, [[R[0], R[1]], [330, 70], [700, 60], [890, 330]], W * 1.1, Y, { tail: .05 }); if (photo) { disc(g, 2, 850, 455, .66, L, .35); me(); } else { me(); disc(g, 2, 850, 455, .66, L, .35); } break;
    case 'backhand_d': arrow(g, [[X1 + 60, 190], [900, 220], [860, 330], [Lf[0] + 10, Lf[1] - 20]], W * .8, O, { head: false }); burst(g, Lf[0], Lf[1], 105, 1); disc(g, 1, Lf[0] + 26, Lf[1] - 62, .5, L, .3); me(); break;
    case 'forehand_d': arrow(g, [[X0 - 60, 190], [100, 220], [140, 330], [R[0] - 10, R[1] - 20]], W * .8, O, { head: false }); burst(g, R[0], R[1], 105, 2); disc(g, 1, R[0] - 26, R[1] - 62, .5, L, -.3); me(); break;
    case 'hammer_d': arrow(g, [[X1 + 60, 330], [760, 60], [560, 40], [R[0] + 30, R[1] - 40]], W * .8, O, { head: false }); burst(g, R[0], R[1] - 26, 105, 3); disc(g, 0, R[0] + 6, R[1] - 74, .5, L, .5); me(); break;
    case 'scoober_d': arrow(g, [[X0 - 60, 300], [330, 60], [560, 40], [Lf[0] - 10, Lf[1] - 40]], W * .8, O, { head: false }); burst(g, Lf[0], Lf[1] - 20, 105, 4); disc(g, 4, Lf[0], Lf[1] - 74, .5, L, -.2); me(); break;
    case 'blade_d': burst(g, Dc[0], Dc[1], 190, 5); me(); break;
    case 'break_backhand_d': arrow(g, [[X1 + 60, 300], [900, 380], [900, 520], [Lf[0] + 6, Lf[1] - 20]], W * .8, O, { head: false }); burst(g, Lf[0], Lf[1], 100, 6); disc(g, 1, Lf[0] + 34, Lf[1] - 48, .48, L, .4); me(); break;
    case 'break_forehand_d': arrow(g, [[X0 - 60, 300], [100, 380], [100, 520], [R[0] - 6, R[1] - 20]], W * .8, O, { head: false }); burst(g, R[0], R[1], 100, 7); disc(g, 1, R[0] - 34, R[1] - 48, .48, L, -.4); me(); break;
    case 'lockdown_backhand_d': case 'lockdown_forehand_d': burst(g, Dc[0], Dc[1], 165, 8); burst(g, Dc[0], Dc[1], 112, 9, [shade(hue, -.4), '#ffffff', '#ffffff']); me(); break;
    case 'travel': me(); arrow(g, [[345, 470], [330, 300], [360, 190], [500, 178]], W * .85, Y); arrow(g, [[655, 330], [670, 500], [640, 600], [500, 612]], W * .85, Y); break;
    case 'reset': arrow(g, [[790, 650], [850, 60], [350, 20], [345, 440]], W * 1.3, Y, { tail: .5 }); me(); break;
    case 'stall_out': me(); letters(g, '10', 500, 585, 250, 1, -.05); break;
    case 'sideline_trap': { me(); const cone = (x: number, y: number, k: number) => { g.fillStyle = '#c94f16'; g.beginPath(); g.moveTo(x - 34 * k, y); g.lineTo(x - 9 * k, y - 92 * k); g.lineTo(x + 9 * k, y - 92 * k); g.lineTo(x + 34 * k, y); g.fill(); g.fillStyle = '#f0812d'; g.beginPath(); g.moveTo(x - 34 * k, y); g.lineTo(x - 9 * k, y - 92 * k); g.lineTo(x + 2 * k, y - 92 * k); g.lineTo(x + 6 * k, y); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 20 * k, y - 58 * k, 40 * k, 17 * k); }; const yy = Math.min(Y1 - 26, 800); g.fillStyle = '#1d1030'; g.fillRect(X0, yy - 30, X1 - X0, 44); g.fillStyle = '#fff'; g.fillRect(X0, yy - 22, X1 - X0, 28); cone(D.f[0] + 60, yy + 4, 1.5); cone(D.f[2] - 60, yy + 4, 1.5); break; }
    case 'layout_d': { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? shade(hue, .3) : O; const y = D.f[1] + 40 + i * 34, x = D.f[0] - 260 + rnd(i) * 200; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 330, y - 60); g.lineTo(x + 334, y - 50); g.fill(); } const e = [Math.max(R[0], Lf[0]), R[1]]; burst(g, D.f[2] - 14, e[1], 120, 3); disc(g, 1, D.f[2] + 4, e[1] - 36, .56, L, .3); me(); break; }
  }
  g.restore();
  if (photo?.name) {
    const size = Math.min(w, h) * .1; g.save(); g.font = `italic 900 ${size}px ${FONT}, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const tw = Math.min(w * .9, g.measureText(photo.name).width + size * 1.1), x = w * .04, y = h - size * 1.85; g.fillStyle = '#1d1030'; g.beginPath(); g.roundRect(x, y, tw, size * 1.5, size * .45); g.fill(); g.fillStyle = '#ffd23f'; g.fillText(photo.name, x + size * .5, y + size * .8, tw - size); g.restore();
  }
}

/** For the few places that need a plain picture. Only after `loadCardArt`. */
export function cardPictureUrl(n: CardTypeId, kit: Kit, cast?: Cast): string {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 720;
  drawCard(c.getContext('2d')!, c.width, c.height, n, kit, cast);
  return c.toDataURL('image/jpeg', 0.9);
}
