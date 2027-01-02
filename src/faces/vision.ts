/** I due modelli MediaPipe, scaricati solo quando servono. Girano nel browser: le foto non escono. */
import type { FaceDetector, ImageSegmenter } from '@mediapipe/tasks-vision';
import loaderUrl from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmUrl from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import faceModelUrl from './blaze_face_full_range.tflite?url';
import personModelUrl from './selfie_multiclass.tflite?url';

export interface Vision { detector: FaceDetector; segmenter: ImageSegmenter }

const files = { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl };
let loading: Promise<Vision> | null = null;

/** Si può richiamare dopo un errore di rete. */
export function loadVision(): Promise<Vision> {
  loading ??= import('@mediapipe/tasks-vision')
    .then(async ({ FaceDetector, ImageSegmenter }) => ({
      detector: await FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: faceModelUrl, delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.5,
      }),
      segmenter: await ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: personModelUrl, delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      }),
    }))
    .catch((e: unknown) => {
      loading = null;
      throw e;
    });
  return loading;
}
