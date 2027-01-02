/** Trova i volti in una foto, nel browser: la foto non viene mai inviata. */
import { loadVision } from './vision';

/** In pixel della foto: centro, larghezza del volto e inclinazione della testa in radianti */
export interface Face { x: number; y: number; size: number; roll: number; score: number }

/** Riquadri più piccoli di così, in pixel o rispetto alla foto, hanno solo volti sgranati o passanti */
const MIN_TILE = 200;
const MIN_SHARE = 1 / 8;
/** Quanto si sovrappongono due riquadri vicini: un volto sul bordo sta intero nell’altro */
const STEP = 0.6;

/** Il modello vede bene solo volti abbastanza grandi: si guarda tutta la foto, poi pezzi sempre più piccoli. */
export function tilesOf(w: number, h: number): Array<{ x: number; y: number; side: number }> {
  const tiles: Array<{ x: number; y: number; side: number }> = [];
  const starts = (length: number, side: number) => {
    if (side >= length) return [(length - side) / 2];
    const n = Math.ceil((length - side) / (side * STEP));
    return Array.from({ length: n + 1 }, (_, i) => ((length - side) * i) / n);
  };
  const longest = Math.max(w, h);
  for (let side = longest; side === longest || (side >= MIN_TILE && side >= longest * MIN_SHARE); side /= 2) {
    for (const y of starts(h, side)) for (const x of starts(w, side)) tiles.push({ x, y, side });
  }
  return tiles;
}

/** Lo stesso volto visto in più riquadri conta una volta: resta il più sicuro. */
export function dropRepeats(faces: Face[]): Face[] {
  const kept: Face[] = [];
  for (const face of [...faces].sort((a, b) => b.score - a.score)) {
    const again = kept.some((k) => Math.hypot(k.x - face.x, k.y - face.y) < Math.max(k.size, face.size) * 0.5);
    if (!again) kept.push(face);
  }
  return kept;
}

export async function findFaces(photo: HTMLCanvasElement): Promise<Face[]> {
  const { detector } = await loadVision();
  const tile = document.createElement('canvas');
  tile.width = tile.height = 384;
  const g = tile.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  const look = (x: number, y: number, side: number): Face[] => {
    const found: Face[] = [];
    const k = tile.width / side;
    g.clearRect(0, 0, tile.width, tile.height);
    g.drawImage(photo, -x * k, -y * k, photo.width * k, photo.height * k);
    for (const { boundingBox: b, keypoints, categories } of detector.detect(tile).detections) {
      if (!b) continue;
      const [right, left] = keypoints;
      found.push({
        x: x + (b.originX + b.width / 2) / k,
        y: y + (b.originY + b.height / 2) / k,
        size: b.width / k,
        roll: right && left ? Math.atan2(left.y - right.y, left.x - right.x) : 0,
        score: categories[0]?.score ?? 0,
      });
    }
    return found;
  };

  const found: Face[] = [];
  let last = performance.now();
  for (const { x, y, side } of tilesOf(photo.width, photo.height)) {
    found.push(...look(x, y, side));
    // La pagina resta viva durante il lavoro
    if (performance.now() - last > 50) {
      await new Promise((resolve) => setTimeout(resolve));
      last = performance.now();
    }
  }
  // Da vicino il volto si misura meglio
  const kept = dropRepeats(found).map((face) => {
    const side = face.size * 5;
    const [near] = look(face.x - side / 2, face.y - side / 2, side)
      .filter((f) => Math.hypot(f.x - face.x, f.y - face.y) < face.size * 0.6)
      .sort((a, b) => b.score - a.score);
    return near ?? face;
  });
  // Da sinistra a destra, come si legge una foto di squadra
  return dropRepeats(kept).sort((a, b) => a.x - b.x);
}
