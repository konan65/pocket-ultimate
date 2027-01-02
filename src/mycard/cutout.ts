/** From a photo to a sticker of the player, all on the phone. */
import modelUrl from './selfie.bin?url';
import { SIZE, parseModel, runModel } from './segment';

/** The framed part of the photo */
export const FRAME_W = 720;
export const FRAME_H = 960;
/** The mask is smaller: enough for soft edges, light for the phone */
const MASK_W = 360;
const MASK_H = 480;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const context = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

/** Opens a picture, upright and not larger than needed. */
export async function openPhoto(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const k = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
    const c = makeCanvas(Math.round(image.naturalWidth * k), Math.round(image.naturalHeight * k));
    context(c).drawImage(image, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Average of each pixel's neighbours within `r`, in the same time whatever `r` is. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (a: Float32Array, n: number, lines: number, step: number, jump: number) => {
    const out = new Float32Array(a.length);
    for (let l = 0; l < lines; l += 1) {
      let sum = 0;
      for (let i = 0; i < Math.min(r, n); i += 1) sum += a[l * jump + i * step];
      for (let i = 0; i < n; i += 1) {
        if (i + r < n) sum += a[l * jump + (i + r) * step];
        if (i - r - 1 >= 0) sum -= a[l * jump + (i - r - 1) * step];
        out[l * jump + i * step] = sum / (Math.min(n - 1, i + r) - Math.max(0, i - r) + 1);
      }
    }
    return out;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** Smooths `p` but keeps the edges that `guide` has in the same place. */
function guided(guide: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const times = (x: Float32Array, y: Float32Array) => x.map((v, i) => v * y[i]);
  const mg = blur(guide, w, h, r);
  const mp = blur(p, w, h, r);
  const gp = blur(times(guide, p), w, h, r);
  const gg = blur(times(guide, guide), w, h, r);
  const a = gp.map((v, i) => (v - mg[i] * mp[i]) / (gg[i] - mg[i] * mg[i] + eps));
  const b = mp.map((v, i) => v - a[i] * mg[i]);
  const ma = blur(a, w, h, r);
  const mb = blur(b, w, h, r);
  return guide.map((v, i) => v * ma[i] + mb[i]);
}

/** Other people further away are left out: keeps the one in the middle of the frame. */
function keepMain(mask: Float32Array): void {
  const label = new Int32Array(mask.length);
  const weight: number[] = [0];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (label[start] || mask[start] < 0.5) continue;
    const id = weight.length;
    weight.push(0);
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % SIZE;
      const y = (i - x) / SIZE;
      weight[id] += Math.exp(-(((x - SIZE / 2) / 60) ** 2) - ((y - SIZE * 0.45) / 90) ** 2);
      for (const j of [x > 0 ? i - 1 : -1, x < SIZE - 1 ? i + 1 : -1, i - SIZE, i + SIZE]) {
        if (j >= 0 && j < mask.length && !label[j] && mask[j] >= 0.5) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
  }
  const main = weight.indexOf(Math.max(...weight));
  if (main === 0) return;
  // Soft edges stay, if they are next to the main person
  const near = blur(Float32Array.from(label, (l) => (l === main ? 1 : 0)), SIZE, SIZE, 4);
  for (let i = 0; i < mask.length; i += 1) if (label[i] !== main && (label[i] || near[i] < 0.02)) mask[i] = 0;
}

let model: ReturnType<typeof parseModel> | null = null;

export interface Box { x: number; y: number; w: number; h: number }

/** One look at a part of the photo; the answer is only about the part inside `frame`. */
function look(photo: HTMLCanvasElement, area: Box, frame: Box, flip: boolean): Float32Array {
  const c = makeCanvas(SIZE, SIZE);
  const g = context(c);
  g.imageSmoothingQuality = 'high';
  if (flip) g.setTransform(-1, 0, 0, 1, SIZE, 0);
  g.drawImage(photo, area.x, area.y, area.w, area.h, 0, 0, SIZE, SIZE);
  const px = g.getImageData(0, 0, SIZE, SIZE).data;
  const rgb = new Float32Array(SIZE * SIZE * 3);
  for (let i = 0; i < SIZE * SIZE; i += 1) for (let k = 0; k < 3; k += 1) rgb[i * 3 + k] = px[i * 4 + k] / 255;
  const found = runModel(model!, rgb);
  const answer = g.createImageData(SIZE, SIZE);
  found.forEach((v, i) => { answer.data[i * 4] = v * 255; answer.data[i * 4 + 3] = 255; });
  g.putImageData(answer, 0, 0);
  const out = makeCanvas(SIZE, SIZE);
  const o = context(out);
  if (flip) o.setTransform(-1, 0, 0, 1, SIZE, 0);
  const kx = SIZE / area.w;
  const ky = SIZE / area.h;
  // A mirrored area has the frame on the other side
  const fx = flip ? area.x + area.w - frame.x - frame.w : frame.x - area.x;
  o.drawImage(c, fx * kx, (frame.y - area.y) * ky, frame.w * kx, frame.h * ky, 0, 0, SIZE, SIZE);
  const seen = o.getImageData(0, 0, SIZE, SIZE).data;
  return Float32Array.from({ length: SIZE * SIZE }, (_, i) => seen[i * 4] / 255);
}

/** White where the player is. `framed` is the part of `photo` inside `frame`. Null if nobody was found. */
export async function findPlayer(photo: HTMLCanvasElement, frame: Box, framed: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  if (!model) {
    const response = await fetch(modelUrl);
    if (!response.ok) throw new Error(`model ${response.status}`);
    model = parseModel(await response.arrayBuffer());
  }
  // The crowd behind looks different at every distance, the player doesn't: several looks at the
  // photo, then only what they agree about
  const wider = (k: number): Box => {
    const w = Math.min(photo.width, frame.w * k);
    const h = Math.min(photo.height, frame.h * k);
    return {
      x: Math.min(photo.width - w, Math.max(0, frame.x + frame.w / 2 - w / 2)),
      y: Math.min(photo.height - h, Math.max(0, frame.y + frame.h / 2 - h / 2)),
      w,
      h,
    };
  };
  const looks = [look(photo, frame, frame, false), look(photo, frame, frame, true), look(photo, wider(1.35), frame, false), look(photo, wider(2), frame, true)];
  const found = looks[0].map((_, i) => {
    const mean = looks.reduce((sum, l) => sum + l[i], 0) / looks.length;
    // From "three out of four" on
    return Math.min(1, Math.max(0, (mean - 0.5) / 0.4));
  });
  keepMain(found);
  if (found.reduce((n, v) => n + (v > 0.5 ? 1 : 0), 0) < SIZE * SIZE * 0.01) return null;

  // Larger, then closer to the real edges of the photo
  const small = makeCanvas(SIZE, SIZE);
  const g = context(small);
  const rough = g.createImageData(SIZE, SIZE);
  found.forEach((v, i) => { rough.data[i * 4] = v * 255; rough.data[i * 4 + 3] = 255; });
  g.putImageData(rough, 0, 0);
  const mask = makeCanvas(MASK_W, MASK_H);
  const m = context(mask);
  m.drawImage(small, 0, 0, MASK_W, MASK_H);
  const wide = m.getImageData(0, 0, MASK_W, MASK_H).data;
  m.drawImage(framed, 0, 0, MASK_W, MASK_H);
  const image = m.getImageData(0, 0, MASK_W, MASK_H);
  const n = MASK_W * MASK_H;
  const light = new Float32Array(n);
  const sure = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    light[i] = (image.data[i * 4] * 0.3 + image.data[i * 4 + 1] * 0.59 + image.data[i * 4 + 2] * 0.11) / 255;
    sure[i] = wide[i * 4] / 255;
  }
  const edges = guided(light, sure, MASK_W, MASK_H, 5, 0.0008);
  for (let i = 0; i < n; i += 1) {
    const t = Math.min(1, Math.max(0, (edges[i] - 0.38) / 0.34));
    image.data.fill(255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = t * t * (3 - 2 * t) * 255;
  }
  m.putImageData(image, 0, 0);
  return mask;
}

/** Everything kept: for photos where the cut doesn't work, to be finished by hand. */
export function fullMask(): HTMLCanvasElement {
  const mask = makeCanvas(MASK_W, MASK_H);
  const g = context(mask);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, MASK_W, MASK_H);
  return mask;
}

/** Flatter patches of colour, closer to the drawings of the other cards. */
function paintLike(photo: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(photo.width, photo.height);
  const g = context(c);
  g.drawImage(photo, 0, 0);
  const image = g.getImageData(0, 0, c.width, c.height);
  const d = image.data;
  const n = c.width * c.height;
  const ch = [0, 1, 2].map((k) => {
    const v = new Float32Array(n);
    for (let i = 0; i < n; i += 1) v[i] = d[i * 4 + k] / 255;
    return guided(v, v, c.width, c.height, 5, 0.006);
  });
  const LEVELS = 7;
  for (let i = 0; i < n; i += 1) {
    const l = ch[0][i] * 0.3 + ch[1][i] * 0.59 + ch[2][i] * 0.11;
    // Steps of light, each with a short ramp instead of a hard line
    const s = Math.min(1, Math.max(0, (l - 0.5) * 1.12 + 0.53)) * LEVELS;
    const f = s - Math.floor(s);
    const r = Math.min(1, Math.max(0, (f - 0.3) / 0.4));
    const t = (Math.floor(s) + r * r * (3 - 2 * r)) / LEVELS;
    for (let k = 0; k < 3; k += 1) d[i * 4 + k] = (t + (ch[k][i] - l) * 1.35) * 255;
  }
  g.putImageData(image, 0, 0);
  return c;
}

export interface Sticker {
  canvas: HTMLCanvasElement;
  /** The body goes on below the photo: it must come out of the bottom edge of the card */
  cutBottom: boolean;
}

/** The player alone, with a light border around. */
export function makeSticker(photo: HTMLCanvasElement, mask: HTMLCanvasElement, painted: boolean): Sticker | null {
  const a = context(mask).getImageData(0, 0, mask.width, mask.height).data;
  let [x0, y0, x1, y1] = [mask.width, mask.height, -1, -1];
  for (let y = 0; y < mask.height; y += 1) for (let x = 0; x < mask.width; x += 1) {
    if (a[(y * mask.width + x) * 4 + 3] < 90) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;
  const k = photo.width / mask.width;
  const cut = makeCanvas(photo.width, photo.height);
  const g = context(cut);
  g.imageSmoothingQuality = 'high';
  g.drawImage(mask, 0, 0, cut.width, cut.height);
  g.globalCompositeOperation = 'source-in';
  g.drawImage(painted ? paintLike(photo) : photo, 0, 0);

  const PAD = 18;
  const w = Math.round((x1 - x0 + 1) * k);
  const h = Math.round((y1 - y0 + 1) * k);
  const shape = (colour: string) => {
    const s = makeCanvas(w, h);
    const q = context(s);
    q.drawImage(cut, -x0 * k, -y0 * k);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = colour;
    q.fillRect(0, 0, w, h);
    return s;
  };
  const canvas = makeCanvas(w + PAD * 2, h + PAD * 2);
  const o = context(canvas);
  for (const [colour, r] of [['#1d1030', 15], ['#ffffff', 10]] as const) {
    const s = shape(colour);
    for (let i = 0; i < 24; i += 1) o.drawImage(s, PAD + Math.cos((i / 24) * 6.283) * r, PAD + Math.sin((i / 24) * 6.283) * r);
  }
  o.drawImage(cut, x0 * k, y0 * k, w, h, PAD, PAD, w, h);
  return { canvas, cutBottom: y1 >= mask.height * 0.965 };
}
