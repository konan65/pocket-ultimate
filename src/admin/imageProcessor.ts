import { tr } from '../i18n';
export interface ProcessedImage {
  dataUrl: string;
  base64: string;
  sizeBytes: number;
  width: number;
  height: number;
}

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const CARD_TARGET_WIDTH = 600;
const CARD_TARGET_HEIGHT = 450;
const CARD_JPEG_QUALITY = 0.84;
const LOGO_MAX_DIM = 256;

function validateImageFile(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Seleziona un file immagine valido (JPG, PNG, WebP...).', 'Choose a valid image file (JPG, PNG, WebP...).'));
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(tr('Immagine troppo grande (massimo 25 MB).', 'Image too large (25 MB maximum).'));
  }
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(tr('Impossibile leggere il file immagine selezionato.', 'Can’t read the selected image file.')));
    };
    img.src = url;
  });
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/**
 * Ritaglia in 4:3 centrato in orizzontale e orientato in alto (20%) per non
 * tagliare i volti dei giocatori, quindi comprime a JPEG 600×450.
 */
export async function processCardPhoto(file: File): Promise<ProcessedImage> {
  validateImageFile(file);
  const { img, cleanup } = await loadImageFromFile(file);
  try {
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (!srcW || !srcH) {
      throw new Error(tr('Dimensioni immagine non valide.', 'Invalid image size.'));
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
      throw new Error(tr('Canvas 2D non disponibile nel browser.', 'Canvas 2D isn’t available in this browser.'));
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

    const dataUrl = canvas.toDataURL('image/jpeg', CARD_JPEG_QUALITY);
    const base64 = dataUrl.split(',')[1] ?? '';
    return {
      dataUrl,
      base64,
      sizeBytes: estimateBase64Bytes(base64),
      width: CARD_TARGET_WIDTH,
      height: CARD_TARGET_HEIGHT,
    };
  } finally {
    cleanup();
  }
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
      throw new Error(tr('Canvas 2D non disponibile nel browser.', 'Canvas 2D isn’t available in this browser.'));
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
