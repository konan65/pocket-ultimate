export interface ProcessedImage {
  dataUrl: string;
  base64: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface ProcessCardOptions {
  cartoonize?: boolean;
}

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const CARD_TARGET_WIDTH = 600;
const CARD_TARGET_HEIGHT = 450;
const CARD_JPEG_QUALITY = 0.84;
const LOGO_MAX_DIM = 256;

function validateImageFile(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new Error('Seleziona un file immagine valido (JPG, PNG, WebP...).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Immagine troppo grande (massimo 25 MB).');
  }
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossibile leggere il file immagine selezionato.'));
    };
    img.src = url;
  });
}

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossibile caricare l’immagine da cartoonizzare.'));
    img.src = src;
  });
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return value | 0;
}

/**
 * Un passaggio del filtro di Kuwahara usando Summed-Area Tables (integral images)
 * in O(w*h) indipendentemente dal raggio. Produce campiture piatte con bordi puliti
 * in stile illustrazione/poster (simile a `public/tutorial/giorgio.webp`).
 */
function runKuwaharaPass(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): void {
  const stride = width + 1;
  const size = stride * (height + 1);
  const sumR = new Float64Array(size);
  const sumG = new Float64Array(size);
  const sumB = new Float64Array(size);
  const sumLum = new Float64Array(size);
  const sumLum2 = new Float64Array(size);

  for (let y = 0; y < height; y += 1) {
    let rowR = 0;
    let rowG = 0;
    let rowB = 0;
    let rowL = 0;
    let rowL2 = 0;
    const dstRow = (y + 1) * stride;
    const prevRow = y * stride;
    const srcRow = y * width * 4;

    for (let x = 0; x < width; x += 1) {
      const p = srcRow + x * 4;
      const r = src[p];
      const g = src[p + 1];
      const b = src[p + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      rowR += r;
      rowG += g;
      rowB += b;
      rowL += lum;
      rowL2 += lum * lum;

      const idx = dstRow + x + 1;
      const up = prevRow + x + 1;
      sumR[idx] = sumR[up] + rowR;
      sumG[idx] = sumG[up] + rowG;
      sumB[idx] = sumB[up] + rowB;
      sumLum[idx] = sumLum[up] + rowL;
      sumLum2[idx] = sumLum2[up] + rowL2;
    }
  }

  for (let y = 0; y < height; y += 1) {
    const yMin = y - radius < 0 ? 0 : y - radius;
    const yMax = y + radius >= height ? height - 1 : y + radius;

    for (let x = 0; x < width; x += 1) {
      const xMin = x - radius < 0 ? 0 : x - radius;
      const xMax = x + radius >= width ? width - 1 : x + radius;

      // 4 quadranti sovrapposti sul pixel centrale
      const quads: [number, number, number, number][] = [
        [xMin, yMin, x, y],
        [x, yMin, xMax, y],
        [xMin, y, x, yMax],
        [x, y, xMax, yMax],
      ];

      let bestVar = Infinity;
      let bestR = 0;
      let bestG = 0;
      let bestB = 0;

      for (let q = 0; q < 4; q += 1) {
        const [x0, y0, x1, y1] = quads[q];
        const count = (x1 - x0 + 1) * (y1 - y0 + 1);
        const a = y0 * stride + x0;
        const b = y0 * stride + (x1 + 1);
        const c = (y1 + 1) * stride + x0;
        const d = (y1 + 1) * stride + (x1 + 1);

        const lumSum = sumLum[d] - sumLum[b] - sumLum[c] + sumLum[a];
        const lum2Sum = sumLum2[d] - sumLum2[b] - sumLum2[c] + sumLum2[a];
        const meanL = lumSum / count;
        const variance = lum2Sum / count - meanL * meanL;

        if (variance < bestVar) {
          bestVar = variance;
          bestR = (sumR[d] - sumR[b] - sumR[c] + sumR[a]) / count;
          bestG = (sumG[d] - sumG[b] - sumG[c] + sumG[a]) / count;
          bestB = (sumB[d] - sumB[b] - sumB[c] + sumB[a]) / count;
        }
      }

      const out = (y * width + x) * 4;
      dst[out] = clampByte(bestR);
      dst[out + 1] = clampByte(bestG);
      dst[out + 2] = clampByte(bestB);
      dst[out + 3] = 255;
    }
  }
}

function runBoxSmoothPass(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  for (let y = 0; y < height; y += 1) {
    const y0 = y > 0 ? y - 1 : 0;
    const y1 = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x += 1) {
      const x0 = x > 0 ? x - 1 : 0;
      const x1 = x < width - 1 ? x + 1 : width - 1;
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let yy = y0; yy <= y1; yy += 1) {
        const row = yy * width * 4;
        for (let xx = x0; xx <= x1; xx += 1) {
          const p = row + xx * 4;
          r += src[p];
          g += src[p + 1];
          b += src[p + 2];
          count += 1;
        }
      }
      const out = (y * width + x) * 4;
      dst[out] = (r / count) | 0;
      dst[out + 1] = (g / count) | 0;
      dst[out + 2] = (b / count) | 0;
      dst[out + 3] = 255;
    }
  }
}

/**
 * Applica lo stile illustrazione vettoriale / cartoon morbido simile a `giorgio.webp`:
 * - leggero pre-smoothing 3×3 per evitare patch quadrate dure
 * - 2 passaggi Kuwahara (raggio 3 poi raggio 1) per campiture piatte con volti riconoscibili
 * - lieve boost di saturazione (+18%) e contrasto (+7%)
 * - quantizzazione tonale morbida (14 livelli per canale miscelati 58% / 42%)
 */
export function applyGiorgioCartoonFilter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const smooth = new Uint8ClampedArray(imageData.data.length);
  const pass1 = new Uint8ClampedArray(imageData.data.length);
  const pass2 = new Uint8ClampedArray(imageData.data.length);

  runBoxSmoothPass(imageData.data, smooth, width, height);
  runKuwaharaPass(smooth, pass1, width, height, 3);
  runKuwaharaPass(pass1, pass2, width, height, 1);

  const levels = 14;
  const step = 255 / (levels - 1);
  const satBoost = 1.18;
  const contrast = 1.07;
  const quantBlend = 0.58;
  const out = imageData.data;

  for (let i = 0; i < pass2.length; i += 4) {
    let r = pass2[i];
    let g = pass2[i + 1];
    let b = pass2[i + 2];

    // Lieve contrasto centrato sui mezzitoni
    r = (r - 128) * contrast + 128;
    g = (g - 128) * contrast + 128;
    b = (b - 128) * contrast + 128;

    // Lieve boost saturazione
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * satBoost;
    g = lum + (g - lum) * satBoost;
    b = lum + (b - lum) * satBoost;

    // Quantizzazione tonale morbida stile vector/poster
    const cr = clampByte(r);
    const cg = clampByte(g);
    const cb = clampByte(b);

    const qr = Math.round(cr / step) * step;
    const qg = Math.round(cg / step) * step;
    const qb = Math.round(cb / step) * step;

    out[i] = clampByte(qr * quantBlend + cr * (1 - quantBlend));
    out[i + 1] = clampByte(qg * quantBlend + cg * (1 - quantBlend));
    out[i + 2] = clampByte(qb * quantBlend + cb * (1 - quantBlend));
    out[i + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
}

function renderImageToCardCanvas(
  img: HTMLImageElement,
  cartoonize: boolean,
): ProcessedImage {
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  if (!srcW || !srcH) {
    throw new Error('Dimensioni immagine non valide.');
  }

  const targetRatio = CARD_TARGET_WIDTH / CARD_TARGET_HEIGHT;
  const srcRatio = srcW / srcH;

  let cropW = srcW;
  let cropH = srcH;
  let cropX = 0;
  let cropY = 0;

  if (srcRatio > targetRatio) {
    cropW = Math.round(srcH * targetRatio);
    cropX = Math.round((srcW - cropW) / 2);
  } else if (srcRatio < targetRatio) {
    cropH = Math.round(srcW / targetRatio);
    cropY = Math.round((srcH - cropH) * 0.2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_TARGET_WIDTH;
  canvas.height = CARD_TARGET_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D non disponibile nel browser.');
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, CARD_TARGET_WIDTH, CARD_TARGET_HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    cropX,
    cropY,
    cropW,
    cropH,
    0,
    0,
    CARD_TARGET_WIDTH,
    CARD_TARGET_HEIGHT,
  );

  if (cartoonize) {
    applyGiorgioCartoonFilter(ctx, CARD_TARGET_WIDTH, CARD_TARGET_HEIGHT);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', CARD_JPEG_QUALITY);
  const base64 = dataUrl.split(',')[1] ?? '';
  return {
    dataUrl,
    base64,
    sizeBytes: estimateBase64Bytes(base64),
    width: CARD_TARGET_WIDTH,
    height: CARD_TARGET_HEIGHT,
  };
}

/** La foto intera su un canvas, per cercarci i volti. Oltre 4096 pixel i telefoni non reggono. */
export async function loadPhotoCanvas(file: File): Promise<HTMLCanvasElement> {
  validateImageFile(file);
  const { img, cleanup } = await loadImageFromFile(file);
  try {
    const k = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    const ctx = canvas.getContext('2d');
    if (!ctx || !canvas.width || !canvas.height) throw new Error('Impossibile leggere la foto.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    cleanup();
  }
}

export function canvasToPng(canvas: HTMLCanvasElement): ProcessedImage {
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] ?? '';
  return { dataUrl, base64, sizeBytes: estimateBase64Bytes(base64), width: canvas.width, height: canvas.height };
}

/**
 * Ritaglia in 4:3 centrato in orizzontale e orientato in alto (20%) per non
 * tagliare i volti dei giocatori, applica opzionalmente lo stile cartoon Giorgio
 * (attivo di default) e comprime a JPEG 600×450.
 */
export async function processCardPhoto(
  file: File,
  options: ProcessCardOptions = {},
): Promise<ProcessedImage> {
  validateImageFile(file);
  const { img, cleanup } = await loadImageFromFile(file);
  try {
    return renderImageToCardCanvas(img, options.cartoonize ?? true);
  } finally {
    cleanup();
  }
}

/**
 * Applica lo stile cartoon Giorgio a una foto già caricata (data URL o URL CORS-friendly).
 */
export async function cartoonizeImageUrl(src: string): Promise<ProcessedImage> {
  const img = await loadImageFromUrl(src);
  return renderImageToCardCanvas(img, true);
}

/**
 * Ridimensiona un logo mantenendo proporzioni e trasparenza dentro 256×256 PNG.
 */
export async function processTeamLogo(file: File): Promise<ProcessedImage> {
  validateImageFile(file);
  const { img, cleanup } = await loadImageFromFile(file);
  try {
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (!srcW || !srcH) {
      throw new Error('Dimensioni logo non valide.');
    }

    const scale = Math.min(1, LOGO_MAX_DIM / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D non disponibile nel browser.');
    }

    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] ?? '';
    return {
      dataUrl,
      base64,
      sizeBytes: estimateBase64Bytes(base64),
      width,
      height,
    };
  } finally {
    cleanup();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
