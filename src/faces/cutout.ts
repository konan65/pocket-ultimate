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

/** Sotto questa misura, in pixel, sulla carta si vede sgranato */
export const SMALL_FACE = 45;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Larga in alto per i capelli, stretta al mento. */
function headShape(g: CanvasRenderingContext2D): void {
  const [cx, top, bottom] = [W / 2, PAD, H - PAD];
  const r = W / 2 - PAD;
  const mid = top + (bottom - top) * 0.44;
  g.beginPath();
  g.moveTo(cx, top);
  g.bezierCurveTo(cx + r * 0.72, top, cx + r, top + (mid - top) * 0.42, cx + r, mid);
  g.bezierCurveTo(cx + r, mid + (bottom - mid) * 0.55, cx + r * 0.5, bottom, cx, bottom);
  g.bezierCurveTo(cx - r * 0.5, bottom, cx - r, mid + (bottom - mid) * 0.55, cx - r, mid);
  g.bezierCurveTo(cx - r, top + (mid - top) * 0.42, cx - r * 0.72, top, cx, top);
  g.closePath();
}

/** Dove c’è la persona, da 0 a 1. Null se la divisione non è credibile: resta l’ovale intero. */
function findPerson(vision: Vision, upright: HTMLCanvasElement): Float32Array | null {
  const result = vision.segmenter.segment(upright);
  const masks = result.confidenceMasks;
  const mask = masks?.[masks.length - 1];
  const sure = mask && new Float32Array(mask.getAsFloat32Array());
  result.close();
  if (!sure || sure.length !== W * H) return null;
  // Il volto deve esserci quasi tutto
  let inside = 0;
  let total = 0;
  for (let y = Math.round(H * 0.4); y < H * 0.75; y += 4) for (let x = Math.round(W * 0.33); x < W * 0.67; x += 4) {
    total += 1;
    if (sure[y * W + x] > 0.5) inside += 1;
  }
  return inside / total > 0.85 ? sure : null;
}

/** Raddrizzato, senza sfondo, nello stile dei disegni e con il bordo bianco. */
export function makeFaceSticker(vision: Vision, photo: HTMLCanvasElement, face: Face): HTMLCanvasElement {
  const picture = makeCanvas(W, H);
  const p = picture.getContext('2d', { willReadFrequently: true })!;
  p.imageSmoothingQuality = 'high';
  p.fillStyle = '#d9dde8';
  p.fillRect(0, 0, W, H);
  const k = (W - PAD * 2) / (face.size * HEAD_W);
  // Il centro del volto sta sotto il centro della testa
  p.translate(W / 2, H * 0.56);
  p.rotate(-face.roll);
  p.scale(k, k);
  p.drawImage(photo, -face.x, -face.y);
  p.setTransform(1, 0, 0, 1, 0, 0);

  const person = findPerson(vision, picture);
  applyGiorgioCartoonFilter(p, W, H);

  const head = makeCanvas(W, H);
  const h = head.getContext('2d', { willReadFrequently: true })!;
  headShape(h);
  h.fill();
  if (person) {
    const image = h.getImageData(0, 0, W, H);
    for (let i = 0; i < person.length; i += 1) {
      image.data[i * 4 + 3] *= Math.min(1, Math.max(0, (person[i] - 0.35) / 0.3));
    }
    h.putImageData(image, 0, 0);
  }
  h.globalCompositeOperation = 'source-in';
  h.drawImage(picture, 0, 0);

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
  return sticker;
}
