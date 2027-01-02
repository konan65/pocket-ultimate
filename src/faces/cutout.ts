/** Dal volto trovato nella foto all’adesivo da mettere sulla testa del disegno. */
import { applyGiorgioCartoonFilter } from '../admin/imageProcessor';
import type { Face } from './detect';
import type { Vision } from './vision';

const W = 300;
const H = 360;
/** Spazio per i bordi dell’adesivo */
const PAD = 16;
/** Il volto trovato va dalle sopracciglia al mento: testa e capelli sono più grandi */
const HEAD_W = 1.5;
/** Il centro del volto sta sotto il centro della testa */
const FACE_Y = 0.56;
/** Dove si lavora: c’è posto anche per tanti capelli */
const WW = 400;
const WH = 480;
const RAYS = 120;
/** Quello che si fa vedere al modello: più largo dell’adesivo */
const VIEW = 256;
const VIEW_ZOOM = 0.4;

/** Sotto questa misura, in pixel, sulla carta si vede sgranato */
export const SMALL_FACE = 45;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** La testa che ci si aspetta attorno al volto: 1 sul bordo, meno dentro. */
function headOval(x: number, y: number): number {
  const dy = y - WH * FACE_Y;
  const ry = dy < 0 ? H * 0.5 : H * 0.41;
  return Math.hypot((x - WW / 2) / (W / 2 - PAD), dy / ry);
}

/** Media su un quadrato di lato 2r+1, in due passate */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, length: number, lines: number, step: number, jump: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l += 1) {
      const at = (i: number) => l * jump + Math.min(length - 1, Math.max(0, i)) * step;
      let sum = 0;
      for (let i = -r; i <= r; i += 1) sum += from[at(i)];
      for (let i = 0; i < length; i += 1) {
        to[at(i)] = sum / (2 * r + 1);
        sum += from[at(i + r + 1)] - from[at(i - r)];
      }
    }
    return to;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** Filtro guidato: porta il bordo della maschera sui bordi veri della foto */
function snapToEdges(mask: Float32Array, photo: Uint8ClampedArray, w: number, h: number, r: number): Float32Array {
  const light = new Float32Array(mask.length);
  for (let i = 0; i < light.length; i += 1) {
    light[i] = (0.299 * photo[i * 4] + 0.587 * photo[i * 4 + 1] + 0.114 * photo[i * 4 + 2]) / 255;
  }
  const blur = (a: Float32Array) => boxBlur(a, w, h, r);
  const [meanI, meanP] = [blur(light), blur(mask)];
  const [corrI, corrIP] = [blur(light.map((v) => v * v)), blur(light.map((v, i) => v * mask[i]))];
  const a = corrI.map((v, i) => (corrIP[i] - meanI[i] * meanP[i]) / (v - meanI[i] ** 2 + 0.002));
  const b = a.map((v, i) => meanP[i] - v * meanI[i]);
  const [meanA, meanB] = [blur(a), blur(b)];
  return light.map((v, i) => meanA[i] * v + meanB[i]);
}

/**
 * Una testa è tonda: il bordo si misura a raggiera dal centro del volto e ogni raggio deve andare
 * d’accordo con i vicini. Così spariscono ciuffi di sfondo, colletti e capelli di chi sta accanto.
 */
function roundOff(mask: Float32Array): Float32Array {
  const [cx, cy] = [WW / 2, WH * FACE_Y - H * 0.06];
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const t = (i / RAYS) * Math.PI * 2;
    let edge = 0;
    for (let r = 0; r < WH; r += 1) {
      const [x, y] = [Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r)];
      if (x < 0 || y < 0 || x >= WW || y >= WH) break;
      if (mask[y * WW + x] > 0.5) edge = r;
      // Un buchetto si salta, uno stacco vero no
      else if (r - edge > 6) break;
    }
    return edge;
  });
  const around = (list: number[], i: number, reach: number) =>
    Array.from({ length: reach * 2 + 1 }, (_, k) => list[(i + k - reach + RAYS) % RAYS]);
  const agreed = rays.map((_, i) => around(rays, i, 9).sort((p, q) => p - q)[8]);
  const smooth = agreed.map((_, i) => around(agreed, i, 3).reduce((p, q) => p + q, 0) / 7);
  return mask.map((_, i) => {
    const [x, y] = [(i % WW) - cx, Math.floor(i / WW) - cy];
    const at = ((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * RAYS;
    const [from, part] = [Math.floor(at), at % 1];
    const r = smooth[from % RAYS] * (1 - part) + smooth[(from + 1) % RAYS] * part;
    return Math.hypot(x, y) <= r ? 1 : 0;
  });
}

/** Il volto raddrizzato, con `zoom` minore di 1 per vederne di più attorno */
function straighten(photo: HTMLCanvasElement, face: Face, w: number, h: number, faceY: number, zoom: number): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#d9dde8';
  g.fillRect(0, 0, w, h);
  const k = ((W - PAD * 2) / (face.size * HEAD_W)) * zoom;
  g.translate(w / 2, h * faceY);
  g.rotate(-face.roll);
  g.scale(k, k);
  g.drawImage(photo, -face.x, -face.y);
  return c;
}

/** Gruppi riconosciuti dal modello */
const [HAIR, BODY, FACE, EXTRA] = [1, 2, 3, 5];

/** Capelli e viso, da 0 a 1, già sui bordi della foto. Null se la testa non si distingue. */
function findHead(vision: Vision, photo: HTMLCanvasElement, face: Face, picture: HTMLCanvasElement): Float32Array | null {
  // Il modello lavora a 256×256 e vuole vedere anche le spalle
  const view = straighten(photo, face, VIEW, VIEW, 0.45, VIEW_ZOOM);
  const result = vision.segmenter.segment(view);
  const masks = (result.confidenceMasks ?? []).map((m) => new Float32Array(m.getAsFloat32Array()));
  result.close();
  if (masks.length < 6 || masks[0].length !== VIEW * VIEW) return null;

  const head = new Float32Array(WW * WH);
  let inside = 0;
  let total = 0;
  for (let y = 0; y < WH; y += 1) {
    for (let x = 0; x < WW; x += 1) {
      const i = y * WW + x;
      const vx = Math.round(VIEW / 2 + (x - WW / 2) * VIEW_ZOOM);
      const vy = Math.round(VIEW * 0.45 + (y - WH * FACE_Y) * VIEW_ZOOM);
      if (vx < 0 || vy < 0 || vx >= VIEW || vy >= VIEW) continue;
      const j = vy * VIEW + vx;
      // Le orecchie a volte contano come corpo; il collo no
      const ears = y > WH * 0.44 && y < WH * 0.64 ? masks[BODY][j] : 0;
      head[i] = Math.min(1, masks[HAIR][j] + masks[FACE][j] + masks[EXTRA][j] + ears);
      if (headOval(x, y) < 0.5) {
        total += 1;
        if (masks[HAIR][j] + masks[FACE][j] + masks[EXTRA][j] > 0.5) inside += 1;
        // Il centro del volto c’è sempre, anche dietro occhiali da sole
        head[i] = 1;
      }
    }
  }
  if (inside / total < 0.6) return null;

  const pixels = picture.getContext('2d')!.getImageData(0, 0, WW, WH).data;
  const mask = snapToEdges(boxBlur(head, WW, WH, 2), pixels, WW, WH, 6);
  // I capelli lunghi si fermano poco sotto il mento, con una curva
  for (let y = 0; y < WH; y += 1) for (let x = 0; x < WW; x += 1) {
    if (headOval(x, y) > (y < WH * FACE_Y ? 1.25 : 1.1)) mask[y * WW + x] = 0;
  }
  return roundOff(mask);
}

/** Raddrizzato, senza sfondo, nello stile dei disegni e con il bordo bianco. Ogni testa riempie l’adesivo.
 * `sure`: è davvero una testa, non una mano o una scritta che le somiglia. */
export function makeFaceSticker(vision: Vision, photo: HTMLCanvasElement, face: Face): { sticker: HTMLCanvasElement; sure: boolean } {
  const picture = straighten(photo, face, WW, WH, FACE_Y, 1);
  const found = findHead(vision, photo, face, picture);
  const shape = found ?? Float32Array.from({ length: WW * WH }, (_, i) => (headOval(i % WW, Math.floor(i / WW)) < 1 ? 1 : 0));
  let [x0, y0, x1, y1] = [WW, WH, 0, 0];
  shape.forEach((v, i) => {
    if (v < 0.5) return;
    const [x, y] = [i % WW, Math.floor(i / WW)];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  });
  applyGiorgioCartoonFilter(picture.getContext('2d')!, WW, WH);

  const cut = makeCanvas(WW, WH);
  const c = cut.getContext('2d')!;
  const image = c.createImageData(WW, WH);
  // Un taglio di forbici, non una scaletta di pixel
  boxBlur(boxBlur(shape, WW, WH, 3), WW, WH, 3).forEach((v, i) => {
    image.data[i * 4 + 3] = Math.min(1, Math.max(0, (v - 0.42) / 0.16)) * 255;
  });
  c.putImageData(image, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.drawImage(picture, 0, 0);

  const head = makeCanvas(W, H);
  const h = head.getContext('2d')!;
  h.imageSmoothingQuality = 'high';
  const k = Math.min((W - PAD * 2) / (x1 - x0 + 1), (H - PAD * 2) / (y1 - y0 + 1));
  h.setTransform(k, 0, 0, k, W / 2 - (k * (x0 + x1)) / 2, H - PAD - k * y1);
  h.drawImage(cut, 0, 0);

  const sticker = makeCanvas(W, H);
  const g = sticker.getContext('2d')!;
  for (const [colour, r] of [['#1d1030', 13], ['#ffffff', 9]] as const) {
    const flat = makeCanvas(W, H);
    const f = flat.getContext('2d')!;
    f.drawImage(head, 0, 0);
    f.globalCompositeOperation = 'source-in';
    f.fillStyle = colour;
    f.fillRect(0, 0, W, H);
    for (let i = 0; i < 24; i += 1) {
      g.drawImage(flat, Math.cos((i / 24) * Math.PI * 2) * r, Math.sin((i / 24) * Math.PI * 2) * r);
    }
  }
  g.drawImage(head, 0, 0);
  return { sticker, sure: found !== null };
}
