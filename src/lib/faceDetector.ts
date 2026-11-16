/**
 * Loader MediaPipe Face Landmarker (berjalan 100% di browser, tanpa API key).
 * Model & WASM diunduh sekali lalu di-cache oleh browser.
 */
import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { FaceAnalysisError, type FrameInput, type Point } from './faceAnalysis'

const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${__MEDIAPIPE_VERSION__}/wasm`
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

let landmarkerPromise: Promise<FaceLandmarker> | null = null

export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL)
      const create = (delegate: 'CPU' | 'GPU') =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: 'IMAGE',
          numFaces: 2, // 2 agar bisa mendeteksi "lebih dari satu wajah"
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          outputFaceBlendshapes: false,
          // Matrix pose dicatat di raw_metrics.poseMediapipe untuk verifikasi/kalibrasi
          outputFacialTransformationMatrixes: true,
        })
      // CPU paling stabil di semua browser (termasuk Safari iOS) untuk satu gambar.
      try {
        return await create('CPU')
      } catch (err) {
        console.warn('Delegate CPU gagal, mencoba GPU', err)
        return await create('GPU')
      }
    })().catch((err) => {
      landmarkerPromise = null // izinkan coba lagi
      console.error(err)
      throw new FaceAnalysisError(
        'MODEL',
        'Gagal memuat model analisis wajah. Periksa koneksi internet lalu coba lagi.',
      )
    })
  }
  return landmarkerPromise
}

/** Deteksi landmark wajah pada satu gambar/frame → input untuk analyzeFrames(). */
export async function detectFrame(image: HTMLImageElement | HTMLCanvasElement, focalPx?: number | null): Promise<FrameInput> {
  const landmarker = await loadFaceLandmarker()
  const result = landmarker.detect(image)
  const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width
  const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height
  const faces: Point[][] = result.faceLandmarks.map((face) => face.map((p) => ({ x: p.x, y: p.y, z: p.z })))
  const matrix = result.facialTransformationMatrixes?.[0]?.data
  return { faces, width, height, matrix: matrix ? Array.from(matrix) : null, focalPx: focalPx ?? null }
}

export interface MeshConnections {
  tesselation: Array<[number, number]>
  contours: Array<[number, number]>
}

let connectionsPromise: Promise<MeshConnections> | null = null

/** Garis-garis mesh wajah (untuk animasi overlay). */
export function getMeshConnections(): Promise<MeshConnections> {
  if (!connectionsPromise) {
    connectionsPromise = import('@mediapipe/tasks-vision').then(({ FaceLandmarker }) => {
      const pairs = (list: Array<{ start: number; end: number }>) => list.map((c) => [c.start, c.end] as [number, number])
      return {
        tesselation: pairs(FaceLandmarker.FACE_LANDMARKS_TESSELATION),
        contours: pairs([
          ...FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
          ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
          ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
          ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
          ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
          ...FaceLandmarker.FACE_LANDMARKS_LIPS,
        ]),
      }
    })
    connectionsPromise.catch(() => (connectionsPromise = null))
  }
  return connectionsPromise
}
