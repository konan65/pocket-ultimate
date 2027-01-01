/**
 * The four goal celebrations, painted like Giorgio's portrait: flat patches of colour, no outlines.
 * Each scene is a pure function of time on a 640x880 stage; `box` is how far the picture must
 * reach around the stage to fill the screen.
 */
import atlasUrl from './players.webp';
import atlas from './players.json';
import heroUrl from '../art/sapucHero.webp';
import throwUrl from '../art/sapucThrow.webp';
import kitAtlasUrl from './kitPlayers.webp';
import kitAtlas from './kitPlayers.json';
import { tr } from '../i18n';
import { FONT, clamp, colourSprite, css, ink, letters, loadArtFont, loadAtlas, mixc, rgb, rnd, shade, type Atlas, type G, type Kit, type Look } from '../art/paint';

export const STAGE_W = 640;
export const STAGE_H = 880;
export const SCENE_MS = 3400;
const W = STAGE_W, H = STAGE_H;

export interface GoalSide extends Kit { tag: string }
export interface GoalInfo {
  team: GoalSide;
  rival: GoalSide;
  /** Score before the goal: scorer and opponent */
  a: number;
  b: number;
  /** No shaking or flashes for who asked their device for less motion */
  calm: boolean;
}
type Clip = keyof typeof atlas;

const box = { l: 0, r: W, t: 0, b: H };
export function setBox(l: number, r: number, t: number, b: number): void { Object.assign(box, { l, r, t, b }); }
const fill = (g: G, c: string) => { g.fillStyle = c; g.fillRect(box.l - 40, box.t - 40, box.r - box.l + 80, box.b - box.t + 80); };

const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const out3 = (k: number) => 1 - (1 - k) ** 3;
// ---- players
let index: Atlas | null = null;
let loading: Promise<void> | null = null;
let cache = new Map<string, HTMLCanvasElement>();

let sapucArt: HTMLImageElement[] | null = null;
let sapucLoading: Promise<void> | null = null;
export const isSapucReady = (): boolean => sapucArt !== null;
/** Safe to call at every match: downloads once, tries again after a failure. */
export function preloadGoalArt(): void {
  loading ??= Promise.all([loadAtlas(atlasUrl), loadArtFont()]).then(([a]) => { index = a; }, () => { loading = null; });
  sapucLoading ??= Promise.all([throwUrl, heroUrl].map(async (url) => { const im = new Image(); im.src = url; await im.decode(); return im; })).then((ims) => { sapucArt = ims; }, () => { sapucLoading = null; });
}
/** The same players wearing the kit with the grin, only for the teams that have it */
let kitIndex: Atlas | null = null;
let kitLoading: Promise<void> | null = null;
export function preloadKitArt(): void {
  kitLoading ??= loadAtlas(kitAtlasUrl, 3).then((a) => { kitIndex = a; }, () => { kitLoading = null; });
}
const inKit = (clip: Clip, look: Look): clip is keyof typeof kitAtlas => !!look.grin && kitIndex !== null && clip in kitAtlas;
const place = (clip: Clip, i: number, look: Look): number[] => (inKit(clip, look) ? kitAtlas[clip][i] : atlas[clip][i]);
export const isGoalArtReady = (): boolean => index !== null;
export function forgetSprites(): void { cache = new Map(); }

function sprite(clip: Clip, i: number, look: Look): HTMLCanvasElement {
  const key = `${clip}${i}${look.main}${look.shorts}${look.accent}${look.skin}${look.hair}${inKit(clip, look)}`;
  let c = cache.get(key);
  if (!c) cache.set(key, (c = colourSprite(inKit(clip, look) ? kitIndex! : index!, place(clip, i, look), look)));
  return c;
}
function put(g: G, clip: Clip, i: number, x: number, y: number, s: number, look: Look, rot = 0) { const m = place(clip, i, look), c = sprite(clip, i, look); g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.drawImage(c, m[4], m[5]); g.restore(); }
const guy = (t: GoalSide): Look => ({ ...t, skin: 0, hair: 0 }), lady = (t: GoalSide): Look => ({ ...t, skin: 0, hair: 2 }), bear = (t: GoalSide): Look => ({ ...t, skin: 1, hair: 1 });

// ---- painted scenery
function blob(g: G, x: number, y: number, rx: number, ry: number, seed: number, col: string) { g.fillStyle = col; g.beginPath(); const n = 9, p: number[][] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = .86 + rnd(seed + i) * .28; p.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); } for (let i = 0; i <= n; i++) { const a = p[i % n], b = p[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; i ? g.quadraticCurveTo(a[0], a[1], mx, my) : g.moveTo(mx, my); } g.fill(); }
function band(g: G, y: number, amp: number, seed: number, col: string, off = 0) { g.fillStyle = col; g.beginPath(); const x0 = Math.floor(box.l / 20) * 20 - 20; g.moveTo(x0, box.b + 40); for (let x = x0; x <= box.r + 40; x += 20) { const u = x + off; g.lineTo(x, y + Math.sin(u * .013 + seed) * amp + Math.sin(u * .031 + seed * 2.3) * amp * .5); } g.lineTo(box.r + 60, box.b + 40); g.fill(); }
function cloud(g: G, x: number, y: number, s: number, seed: number) { for (const [dy, k, c] of [[10, 1, '#b9d9ea'], [0, .95, '#e3f1f8'], [-9, .8, '#ffffff']] as [number, number, string][]) for (let i = 0; i < 5; i++) blob(g, x + (i - 2) * 38 * s * k, y + (dy - Math.sin(i / 4 * 3.14) * 22) * s, 40 * s * k, 21 * s * k, seed + i * 7, c); }
function sky(g: G, evening = false) { const c = evening ? ['#2b2350', '#45306b', '#7a3f77', '#c4596b', '#ef8a5d'] : ['#5db4dd', '#74c1e4', '#8bcdea', '#a3d8ee', '#bfe4f2']; c.forEach((k, i) => (i ? band(g, i * 74, 9, i * 3 + 1, k) : fill(g, k))); }
function sea(g: G, y: number, t: number, off = 0) { g.fillStyle = '#2f86b2'; g.fillRect(box.l - 20, y, box.r - box.l + 40, 300); band(g, y + 22, 3, 2, '#3b9cc4', off); band(g, y + 52, 4, 5, '#57b3d1', off); const span = box.r - box.l + 120; for (let i = 0; i < span / 46; i++) { const x = ((rnd(i) * span - off * .6 + Math.sin(t / 500 + i) * 8) % span + span) % span + box.l - 60; g.fillStyle = i % 3 ? '#a9dcea' : '#ffffff'; g.beginPath(); g.ellipse(x, y + 8 + rnd(i + 30) * 62, 14 + rnd(i + 9) * 22, 2.2, 0, 0, 7); g.fill(); } }
function sand(g: G, y: number, off = 0) { band(g, y - 10, 5, 1, '#ffffff', off); band(g, y - 2, 5, 1.2, '#b98f5c', off); band(g, y + 20, 7, 3, '#d9b378', off); band(g, y + 52, 9, 6, '#ecd09c', off); const span = box.r - box.l + 260; for (let i = 0; i < span * (box.b - y) / 12500; i++) { const x = ((rnd(i + 70) * span - off) % span + span) % span + box.l - 130, yy = y + 80 + rnd(i + 20) * (box.b - y - 80); blob(g, x, yy, 30 + rnd(i) * 50, 5 + rnd(i + 2) * 8, i * 11, i % 2 ? '#dcb97f' : '#f7e2b8'); } }
const FANS: [string, number, number][] = [['#f7b733', 0, 0], ['#2f7fc1', 1, 1], ['#ffffff', 0, 2], ['', 0, 1], ['#3aa17e', 1, 1], ['', 0, 0], ['#e8674a', 0, 2]];
function crowd(g: G, y: number, off: number, o: GoalInfo, t: number, wild: boolean, s = .24, gap = 62, tint = '') { const n0 = Math.floor(off / gap); for (let i = Math.floor(box.l / gap) - 1; i < box.r / gap + 2; i++) { const n = i + n0, f = FANS[((n * 3) % 7 + 7) % 7], x = i * gap - off % gap + rnd(n) * 14, fr = wild ? Math.floor(t / 85 + rnd(n) * 8) % 8 : [0, 0, 1, 0][Math.floor(t / 260 + rnd(n) * 4) % 4]; put(g, 'cheer', fr, x, y - 331 * s + rnd(n + 5) * 10, s, { main: tint || f[0] || o.team.main, shorts: tint || '#ffffff', accent: tint || '#f7b733', skin: f[1], hair: f[2] }); } }
function shadow(g: G, x: number, y: number, rx: number, ry = 11) { g.fillStyle = 'rgba(94,58,32,.42)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }
function splash(g: G, x: number, y: number, k: number, size: number, seed = 0, dir = 0) { if (k <= 0 || k >= 1) return; for (let i = 0; i < 26; i++) { const a = Math.PI + (i + .5) / 26 * Math.PI, v = size * (.45 + rnd(i + seed) * .75), px = x + Math.cos(a) * v * out3(k) + dir * k * 60, py = y + Math.sin(a) * v * out3(k) * 1.1 + k * k * size * .95, r = (1 - k) * (6 + rnd(i + seed + 4) * 17); if (py < y + 14) blob(g, px, py, r * 1.2, r, i * 5 + seed, ['#b98f5c', '#ecd09c', '#f7e2b8', '#d9b378'][i % 4]); } }

function plate(g: G, x: number, y: number, w: number, h: number, col: string) { g.fillStyle = '#1d1030'; g.beginPath(); g.roundRect(x + 5, y + 8, w, h, 14); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill(); }
function score(g: G, o: GoalInfo, t: number, start: number, y: number) { const k = out3(part(t, start, start + 260)); if (!k) return; const v = t > start + 380 ? o.a + 1 : o.a, pop = 1 + .35 * (1 - part(t, start + 380, start + 620)) * (t > start + 380 ? 1 : 0); g.save(); g.translate((1 - k) * (box.l - W), 0); plate(g, 90, y, 460, 82, '#fff7e6'); g.fillStyle = o.team.main; g.beginPath(); g.roundRect(90, y, 150, 82, [14, 0, 0, 14]); g.fill(); g.fillStyle = o.rival.main; g.beginPath(); g.roundRect(400, y, 150, 82, [0, 14, 14, 0]); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 40px ${FONT}, sans-serif`; g.fillStyle = ink(o.team.main); g.fillText(o.team.tag, 165, y + 43, 132); g.fillStyle = ink(o.rival.main); g.fillText(o.rival.tag, 475, y + 43, 132); g.fillStyle = '#1d1030'; g.font = `900 ${54 * pop}px ${FONT}, sans-serif`; g.fillText(String(v), 280, y + 44, 62); g.font = `900 54px ${FONT}, sans-serif`; g.fillText('-', 320, y + 40); g.fillText(String(o.b), 360, y + 44, 62); g.restore(); }
function confetti(g: G, t: number, start: number, o: GoalInfo) { if (t < start) return; const span = box.r - box.l; for (let i = 0; i < 46 * Math.min(2.4, span / W); i++) { const y = box.t + (t - start) * (.22 + rnd(i + 9) * .24) - 40 - rnd(i + 3) * 420; if (y < box.t - 20 || y > box.b) continue; g.save(); g.translate(box.l + rnd(i) * span + Math.sin(t / 260 + i) * 18, y); g.rotate(t / 240 + i); g.scale(1, Math.cos(t / 130 + i * 2)); g.fillStyle = [o.team.main, '#f7b733', '#fff', '#3b9cc4', shade(o.team.main, .4)][i % 5]; g.fillRect(-9, -6, 18, 12); g.restore(); } }

// 1 — the layout dive on the beach
function tuffo(g: G, t: number, o: GoalInfo): void {
  const look = guy(o.team), J = 1000, L = 1560, cam = Math.min(t, L) * .52 + out3(part(t, L, L + 420)) * 60, G = 762, S = .95;
  sky(g); cloud(g, 150 - cam * .06, 330, 1, 3); cloud(g, 560 - cam * .06, 270, .8, 40); sea(g, 430, t, cam * .3); sand(g, 520, cam);
  crowd(g, 610, cam * .75, o, t, t > L, .27, 58);
  // end zone
  const far = box.b + 20 - H, line = 330 + (L * .52 - cam); g.fillStyle = shade(o.team.main, .3); g.globalAlpha = .5; g.beginPath(); g.moveTo(line + 34, 628); g.lineTo(box.r + 20, 628); g.lineTo(box.r + 20, box.b + 20); g.lineTo(line - 56 - far * .36, box.b + 20); g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(line + 28, 628); g.lineTo(line + 40, 628); g.lineTo(line - 44 - far * .36, box.b + 20); g.lineTo(line - 66 - far * .39, box.b + 20); g.fill();
  const cone = (x: number, y: number, s: number) => { shadow(g, x + 6 * s, y, 26 * s, 6 * s); g.fillStyle = '#c94f16'; g.beginPath(); g.moveTo(x - 20 * s, y); g.lineTo(x - 6 * s, y - 50 * s); g.lineTo(x + 6 * s, y - 50 * s); g.lineTo(x + 20 * s, y); g.fill(); g.fillStyle = '#f0812d'; g.beginPath(); g.moveTo(x - 20 * s, y); g.lineTo(x - 6 * s, y - 50 * s); g.lineTo(x + 1 * s, y - 50 * s); g.lineTo(x + 3 * s, y); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 11 * s, y - 32 * s, 22 * s, 9 * s); };
  cone(line + 34, 630, .8);
  const k = part(t, J, L), px = t < J ? 200 + t * .02 : 220 + k * 40, catchT = J + (L - J) * .62;
  if (t < J) { shadow(g, px + 10, G + 4, 74); put(g, 'run', Math.floor(t / 68) % 8, px, G - 190 * S, S, look); for (let i = 0; i < 5; i++) { const q = (t / 270 + i / 5) % 1; blob(g, px - 30 - q * 90, G - q * 26 - 4, 12 * (1 - q) + 2, 8 * (1 - q) + 1, i * 9, '#f7e2b8'); } }
  else { const y = G - 190 * S + (190 - 38) * S * k * k - Math.sin(k * Math.PI) * 74, f = t < catchT ? Math.min(2, Math.floor((t - J) / 115)) : t < L ? 3 + (t > L - 90 ? 1 : 0) : t < L + 260 ? 5 : t < L + 360 ? 6 : 7 + Math.floor(t / 210) % 2; shadow(g, px + 20, G + 4, 90 + k * 80, 12); put(g, 'dive', Number(f), px, y, S, look); }
  if (t < catchT) { const q = t / catchT, from = Math.max(700, box.r + 50), tx = 220 + .62 * 40 + 262, ty = 565; put(g, 'disc', 2 + Math.floor(t / 110) % 2, from - (from - tx) * q, 300 + (ty - 300) * q ** 1.6 - Math.sin(q * 3.14) * 60, .24 + q * .08, look, .1 - q * .25); }
  splash(g, px + 90, G, part(t, L - 20, L + 760), 170, 3, .6); splash(g, px - 40, G + 6, part(t, L + 40, L + 640), 100, 50);
  cone(line - 50, 872, 1.35); confetti(g, t, L + 100, o);
  if (t > L + 40) letters(g, tr('META!', 'GOAL!'), W / 2 - 6, 208, 186, 1 + 1.6 * (1 - out3(part(t, L + 40, L + 260)))); score(g, o, t, L + 420, 262);
}

// 2 — the disc in your face, then the shout
function faccia(g: G, t: number, o: GoalInfo): void {
  const look = lady(o.team), HIT = 1050;
  if (t < HIT) {
    fill(g, shade(o.team.main, -.3)); const cx = 320, cy = 400;
    for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283 + rnd(i) * .1, w = .035 + rnd(i + 4) * .06, r = 90 + ((rnd(i + 8) * 300 + t * .5) % 200); g.fillStyle = [o.team.main, shade(o.team.main, .25), shade(o.team.main, -.15)][i % 3]; g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a - w) * 1700, cy + Math.sin(a - w) * 1700); g.lineTo(cx + Math.cos(a + w) * 1700, cy + Math.sin(a + w) * 1700); g.fill(); }
    const k = part(t, 0, HIT), s = .12 + k ** 2.6 * 3.4, f = k < .3 ? 3 : k < .52 ? 2 : k < .72 ? 1 : 0; put(g, f < 2 ? 'big' : 'disc', f, cx + Math.sin(k * 5) * 50 * (1 - k), cy + Math.cos(k * 4) * 60 * (1 - k), f < 2 ? s * 320 / 880 : s, look, t / 260);
    return;
  }
  const d = t - HIT; sky(g); cloud(g, 130, 250, 1.1, 3); cloud(g, 520, 180, .9, 22); sea(g, 440, t); sand(g, 520);
  crowd(g, 640, 20, o, t, true, .3, 74); shadow(g, 336, 690, 120, 14);
  put(g, 'cheer', Math.floor(d / 80) % 8, 335, 368, .97, look); confetti(g, t, HIT + 150, o);
  const w = part(d, 0, 260); if (w < 1) { g.fillStyle = '#fff'; g.beginPath(); g.arc(320, 400, (1 - out3(w)) * Math.hypot(box.r - box.l, box.b - box.t) * .6, 0, 7); g.fill(); }
  const b = out3(part(d, 330, 520)); if (b) { g.save(); g.translate(0, (1 - b) * 240); plate(g, 28, 700, 584, 150, '#fff7e6'); g.strokeStyle = o.team.main; g.lineWidth = 6; g.beginPath(); g.roundRect(40, 712, 560, 126, 9); g.stroke(); let n = Math.floor((d - 520) / 34); g.fillStyle = '#1d1030'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `italic 900 50px ${FONT}, sans-serif`; const a = tr(`META ${o.team.tag}!`, `${o.team.tag} GOAL!`), c = tr(`Ora siamo ${o.a + 1} a ${o.b}`, `The score is ${o.a + 1} to ${o.b}`); g.fillText(a.slice(0, Math.max(0, n)), 64, 768); g.font = `900 36px ${FONT}, sans-serif`; g.fillText(c.slice(0, Math.max(0, n - a.length)), 64, 816); if (d > 1550 && Math.floor(d / 260) % 2) { g.fillStyle = o.team.main; g.beginPath(); g.moveTo(552, 796); g.lineTo(580, 796); g.lineTo(566, 816); g.fill(); } g.restore(); }
}

// 3 — the bulb scoreboard above the crowd
const cols = 62, rows = 44, LEDS: Record<string, string> = { A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010', G: '0e11101711110f', H: '1111111f111111', I: '0e04040404040e', K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '11111115151b11', X: '11110a040a1111', Y: '11110a04040404', Z: '1f01020408101f', 0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c', '!': '04040404040004', '-': '0000001f000000' };
let bulbs = new Uint8Array(cols * rows);
function bulb(s: string, x: number, y: number, sx: number, sy: number, v: number, top = 0) { [...s].forEach((c, i) => { const h = LEDS[c]; if (h) for (let r = 0; r < 7; r++) { const b = parseInt(h.substr(r * 2, 2), 16); for (let k = 0; k < 5; k++) if (b >> (4 - k) & 1) for (let a = 0; a < sy; a++) for (let e = 0; e < sx; e++) { const X = x + (i * 6 + k) * sx + e, Y = y + r * sy + a; if (X >= 0 && X < cols && Y >= top && Y < rows) bulbs[Y * cols + X] = v; } } }); }
let unlit: HTMLCanvasElement | null = null;
function unlitBoard(): HTMLCanvasElement {
  if (unlit) return unlit;
  unlit = document.createElement('canvas'); unlit.width = 1144; unlit.height = 840;
  const g = unlit.getContext('2d')!; g.scale(2, 2); g.fillStyle = '#47291a';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.beginPath(); g.arc(8 + x * 9.12, 9 + y * 9.3, 3.5, 0, 7); g.fill(); }
  return unlit;
}
function tabellone(g: G, t: number, o: GoalInfo): void {
  sky(g, true); for (let i = 0; i < 30; i++) { g.fillStyle = i % 3 ? '#a58bc4' : '#ffffff'; g.fillRect(box.l + rnd(i) * (box.r - box.l), box.t + rnd(i + 40) * (170 - box.t), 3, 3); }
  band(g, 560, 14, 2, '#8c3f63'); band(g, 600, 10, 8, '#5a2c58');
  // board
  g.fillStyle = '#1b1230'; g.fillRect(96, 480, 26, 260); g.fillRect(518, 480, 26, 260); g.fillStyle = '#3a2c58'; g.fillRect(96, 480, 9, 260); g.fillRect(518, 480, 9, 260);
  g.fillStyle = '#120b22'; g.beginPath(); g.roundRect(18, 54, 612, 460, 20); g.fill(); g.fillStyle = shade(o.team.main, -.3); g.beginPath(); g.roundRect(10, 44, 612, 460, 20); g.fill(); g.fillStyle = o.team.main; g.beginPath(); g.roundRect(10, 44, 604, 450, 20); g.fill(); g.fillStyle = '#23130c'; g.beginPath(); g.roundRect(30, 64, 572, 420, 8); g.fill();
  bulbs = new Uint8Array(cols * rows); const hitT = 950;
  if (t < hitT) { const k = part(t, 100, hitT), hx = -4 + k * 72; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const dx = hx - x, yy = 33 - Math.sin(clamp(x / cols) * 2.6) * 20; if (dx > 0 && Math.abs(y - yy) < 5 - dx * .15) bulbs[y * cols + x] = dx < 11 ? 3 : dx < 21 ? 2 : 1; } }
  else if (t < 1950) { const on = !o.calm && Math.floor((t - hitT) / 250) % 2; if (on) bulbs.fill(3); bulb(tr('META!', 'GOAL!'), 2, 9, 2, 4, on ? 0 : 3); }
  else { const wide = Math.max(o.a + 1, o.b) > 9 ? 2 : 3; bulb(o.team.tag, 1, 4, 1, 1, 3); bulb(o.rival.tag, cols - o.rival.tag.length * 6, 4, 1, 1, 1); const r = Math.round(part(t, 2100, 2420) * 30); bulb(String(o.a), wide === 2 ? 3 : 7, 15 - r, wide, 3, 3, 14); bulb(String(o.a + 1), wide === 2 ? 3 : 7, 45 - r, wide, 3, 3, 14); bulb('-', 29, 22, 1, 1, 2); bulb(String(o.b), wide === 2 ? 37 : 40, 15, wide, 3, 1); }
  g.drawImage(unlitBoard(), 30, 64, 572, 420);
  // One path per colour: thousands of separate fills are slow on phones
  const dots = (min: number, max: number, radius: number, shift: number, color: string) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < bulbs.length; i++) if (bulbs[i] >= min && bulbs[i] <= max) { const X = 38 + i % cols * 9.12 - shift, Y = 73 + Math.floor(i / cols) * 9.3 - shift; g.moveTo(X + radius, Y); g.arc(X, Y, radius, 0, 7); } g.fill(); };
  dots(1, 1, 3.5, 0, '#a8461f'); dots(2, 2, 4.2, 0, '#f08a24'); dots(3, 3, 4.2, 0, '#ffd35c'); dots(2, 2, 1.6, 1, '#ffc062'); dots(3, 3, 1.6, 1, '#fff6d6');
  // people
  crowd(g, 730, 30, o, t, t > hitT, .34, 64, '#4b2a5c'); band(g, 706, 6, 4, '#3a1f48'); shadow(g, 320, 862, 150, 14);
  const wild = t > hitT; put(g, 'cheer', wild ? Math.floor(t / 80) % 8 : [0, 1][Math.floor(t / 300) % 2], 320, 632, .7, lady(o.team)); put(g, 'cheer', wild ? Math.floor(t / 80 + 3) % 8 : 0, 116, 664, .64, { ...o.team, skin: 1, hair: 1 }); put(g, 'cheer', wild ? Math.floor(t / 80 + 5) % 8 : 0, 530, 668, .62, guy(o.team));
  if (t < hitT + 60) { const k = (t - 100) / (hitT - 100); put(g, 'disc', 2 + Math.floor(t / 100) % 2, -80 + k * 800, 390 - Math.sin(k * 2.6) * 190, .5, guy(o.team), -.15 + k * .3); }
  confetti(g, t, hitT + 100, o);
}

// 4 — the spike
function spike(g: G, t: number, o: GoalInfo): void {
  const look = bear(o.team), HIT = 930, after = t > HIT, sh = after && !o.calm ? Math.max(0, 1 - (t - HIT) / 480) * 20 : 0, st = Math.floor(t / 34); g.save(); g.translate((rnd(st) - .5) * 2 * sh, (rnd(st + 7) - .5) * 2 * sh);
  const cx = 320, cy = 470;
  if (after) { const a0 = t / 2600; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + a0; g.fillStyle = i % 2 ? o.team.main : '#f7b733'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 1700, a, a + .36); g.fill(); g.fillStyle = i % 2 ? shade(o.team.main, -.18) : '#ee9a26'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 1700, a + .22, a + .352); g.fill(); } blob(g, cx, cy, 230, 250, 4, shade(o.team.main, .45)); blob(g, cx, cy, 185, 205, 9, '#fff1cf'); }
  else { fill(g, shade(o.team.main, -.45)); const down = t > 640 ? -1 : 1; const tall = box.b - box.t + 320; for (let i = 0; i < 34 * Math.max(1, (box.r - box.l) / W); i++) { const y = ((rnd(i) * tall + t * 1.5 * down) % tall + tall) % tall + box.t - 220, x = box.l + rnd(i + 40) * (box.r - box.l), l = 90 + rnd(i + 3) * 160; g.fillStyle = [o.team.main, shade(o.team.main, -.25), shade(o.team.main, .3)][i % 3]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 7, y + l / 2); g.lineTo(x, y + l); g.lineTo(x - 7, y + l / 2); g.fill(); } }
  band(g, 770, 6, 2, '#b98f5c'); band(g, 782, 6, 3, '#ecd09c'); for (let i = 0; i < 9 * Math.max(1, (box.r - box.l) / W); i++) blob(g, box.l + rnd(i + 5) * (box.r - box.l), 806 + rnd(i) * (box.b - 814), 40 + rnd(i + 1) * 40, 6, i * 7, i % 2 ? '#d9b378' : '#f7e2b8');
  const f = t < 200 ? 0 : t < 320 ? 1 : t < 690 ? 2 + (t > 500 ? 1 : 0) : t < 790 ? 4 : t < 1190 ? 5 : t < 1330 ? 7 : 8 + Math.floor(t / 170) % 2, y = 500 - (t < 200 ? 0 : Math.sin(part(t, 200, 900) * Math.PI) * 60) + (f >= 7 ? 8 : 0);
  shadow(g, 318, 800, 140 - Math.sin(part(t, 200, 900) * Math.PI) * 60, 15); put(g, 'spike', f, 312, y - 22, 1, look);
  if (t > 1190) { const b = part(t, 1190, 1500); put(g, 'disc', 3, 520 + b * 20, 800 - Math.sin(b * 3.14) * 70, .42, look, .2 - b * .1); }
  splash(g, 350, 806, part(t, HIT, HIT + 800), 260, 5); splash(g, 350, 806, part(t, HIT, HIT + 560), 160, 90);
  if (!o.calm && t > HIT && t < HIT + 70) fill(g, '#fff');
  if (t > 1180) letters(g, tr('META!', 'GOAL!'), W / 2 - 6, 200, 196, 1 + 2.4 * (1 - out3(part(t, 1180, 1400))), -.06);
  if (t > 1650) letters(g, `+1 ${o.team.tag}`, W / 2, 858 + (1 - out3(part(t, 1650, 1850))) * 120, 74, 1, -.03, ['#ffffff', '#ffffff', '#fff1cf']);
  g.restore();
}

// 5 — Sapuc: his chrome card spins in, then he steps out of it
const FOIL = ['#ff5f8f', '#ffb54d', '#fdf36b', '#63f2a5', '#4cc9ff', '#a98bff'];
const foil = (g: G, x0: number, y0: number, x1: number, y1: number, shift: number) => { const f = g.createLinearGradient(x0, y0, x1, y1), n = 12; for (let i = 0; i <= n; i++) { const u = (((i / n * 2 + shift) % 1) + 1) % 1 * 6, a = Math.floor(u), k = u - a; f.addColorStop(i / n, css(mixc(rgb(FOIL[a % 6]), rgb(FOIL[(a + 1) % 6]), k))); } return f; };
function star(g: G, x: number, y: number, r: number) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? r * .16 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.fill(); }
function sapucCard(g: G, t: number, out: number) {
  const w = 380, h = 530; g.fillStyle = foil(g, -w / 2, -h / 2, w / 2, h / 2, t / 2600); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 30); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke();
  g.save(); g.beginPath(); g.roundRect(-w / 2 + 20, -h / 2 + 20, w - 40, h - 108, 18); g.clip(); g.fillStyle = '#2a0a63'; g.fillRect(-w / 2, -h / 2, w, h); for (let i = 0; i < 16; i++) { const a = i * .3927 + t / 1900; g.fillStyle = i % 2 ? '#5b21b6' : '#3b1286'; g.beginPath(); g.moveTo(0, -60); g.arc(0, -60, 520, a, a + .3927); g.fill(); } blob(g, 0, -40, 130, 150, 4, '#a855f7'); blob(g, 0, -40, 92, 110, 9, '#e9d5ff');
  const im = sapucArt![0], k = 430 / im.height; g.globalAlpha = 1 - out; g.drawImage(im, -im.width * k / 2, -h / 2 + 34, im.width * k, 430); g.globalAlpha = 1;
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = .45; g.fillStyle = foil(g, -w / 2, -h / 2, w / 2, h / 2, t / 1400 + .4); g.fillRect(-w / 2, -h / 2, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.restore();
  g.fillStyle = '#1d1030'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 900 58px ${FONT}, sans-serif`; g.fillText('SAPUC', -4, h / 2 - 42);
  const s = ((t / 900) % 1.6) * (w + 260) - w / 2 - 130; g.save(); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 30); g.clip(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.moveTo(s, h / 2); g.lineTo(s + 60, h / 2); g.lineTo(s + 190, -h / 2); g.lineTo(s + 130, -h / 2); g.fill(); g.restore();
}
function sapuc(g: G, t: number, o: GoalInfo): void {
  const LAND = 1150, OUT = 1750, cx = 320, cy = 500, sh = t > LAND && !o.calm ? Math.max(0, 1 - (t - LAND) / 420) * 16 : 0, st = Math.floor(t / 34);
  fill(g, '#14063a'); g.save(); g.translate((rnd(st) - .5) * 2 * sh, (rnd(st + 7) - .5) * 2 * sh);
  const lit = part(t, LAND, LAND + 250); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283 + t / 2400, c = FOIL[(i + Math.floor(t / 700)) % 6]; g.globalAlpha = .28 + lit * (i % 2 ? .62 : .3); g.fillStyle = i % 2 ? c : '#3b1286'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 1700, a, a + .2619); g.fill(); } g.globalAlpha = 1;
  const k = out3(part(t, 0, LAND)), turn = (1 - k) * Math.PI * 6, sx = Math.cos(turn), step = out3(part(t, OUT, OUT + 420));
  g.save(); g.translate(cx, cy + (1 - k) * 360); const s = (.12 + k * .98) * (1 - step * .06); g.scale(s * (Math.abs(sx) < .04 ? .04 : sx), s); g.rotate((1 - k) * .5 - step * .05);
  if (sx > 0) sapucCard(g, t, step); else { g.fillStyle = foil(g, -190, -265, 190, 265, t / 1200); g.beginPath(); g.roundRect(-190, -265, 380, 530, 30); g.fill(); g.fillStyle = '#1d1030'; g.beginPath(); g.roundRect(-160, -235, 320, 470, 18); g.fill(); g.fillStyle = '#ffd23f'; star(g, 0, 0, 130); }
  g.restore();
  if (step > 0) { const im = sapucArt![1], H1 = 560 + step * 170, W1 = im.width / im.height * H1, hop = t > OUT + 420 && !o.calm ? Math.abs(Math.sin((t - OUT - 420) / 190)) * 12 : 0; g.globalAlpha = Math.min(1, step * 2); g.drawImage(im, cx - W1 / 2, 925 - H1 * .93 - hop + (1 - step) * 30, W1, H1); g.globalAlpha = 1; }
  for (let i = 0; i < 26; i++) { const q = ((t / 900 + rnd(i)) % 1), x = box.l + rnd(i + 40) * (box.r - box.l), y = box.t + rnd(i + 80) * (box.b - box.t); g.fillStyle = '#fff'; g.globalAlpha = Math.sin(q * 3.14) * (.3 + lit * .7); star(g, x, y, 10 + rnd(i + 9) * 24); } g.globalAlpha = 1;
  if (!o.calm && t > LAND && t < LAND + 70) fill(g, '#fff');
  confetti(g, t, LAND + 150, o);
  if (t > LAND + 120) letters(g, 'SAPUC!', cx - 6, 142, 146, 1 + 1.8 * (1 - out3(part(t, LAND + 120, LAND + 340))), -.05, ['#ffffff', '#dfe9ff', '#9fb4e6', '#5b6fb0', '#c9d6f7']);
  score(g, o, t, OUT + 350, 772); g.restore();
}
export const SCENES = { tuffo, faccia, tabellone, spike, sapuc };
export type SceneName = keyof typeof SCENES;
/** Sapuc's own scene is only for his goals */
export const RANDOM_SCENES = (Object.keys(SCENES) as SceneName[]).filter((name) => name !== 'sapuc');
