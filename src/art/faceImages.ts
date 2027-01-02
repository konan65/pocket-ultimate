/** I volti dei giocatori già scaricati, pronti da mettere sui disegni. */
const ready = new Map<string, HTMLImageElement>();
const loading = new Map<string, Promise<void>>();

export const getFaceImage = (src: string): HTMLImageElement | undefined => ready.get(src);

/** Si può richiamare dopo un errore di rete. */
export function loadFaceImage(src: string): Promise<void> {
  let job = loading.get(src);
  if (!job) {
    const img = new Image();
    // Serve per poter esportare il disegno come immagine
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.src = src;
    job = img.decode().then(
      () => void ready.set(src, img),
      (e: unknown) => {
        loading.delete(src);
        throw e;
      },
    );
    loading.set(src, job);
  }
  return job;
}
