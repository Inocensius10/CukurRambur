/**
 * Logika analisis wajah CukurAI (fungsi murni — tanpa DOM, mudah dites).
 *
 * Input: 478 landmark MediaPipe Face Landmarker (koordinat dinormalisasi 0..1)
 * yang dikalikan dengan ukuran gambar agar menjadi piksel.
 *
 * Catatan kalibrasi (diukur dari canonical_face_model.obj MediaPipe = "wajah rata-rata"):
 *   - Titik 10 berada di dahi atas, BUKAN garis rambut. Sepertiga atas wajah
 *     (10 → glabella) hanya ±48% dari sepertiga tengah. Karena itu tinggi wajah
 *     dikalikan FACE_HEIGHT_CALIBRATION (≈1.2) untuk memperkirakan garis rambut.
 *   - Lebar dahi 54↔284 ≈ 0.82 × lebar pipi dan rahang 172↔397 ≈ 0.78 × lebar pipi
 *     pada wajah rata-rata, sehingga profil R2/R3 di bawah sudah disesuaikan
 *     ("ruang landmark"), bukan angka antropometri mentah.
 */
import type { FaceShape, Level, Measurements, ShapeScores } from './types'

export interface Point {
  x: number
  y: number
  z?: number
}

/** Indeks landmark MediaPipe yang dipakai (sisi A = kiri gambar, sisi B = kanan gambar). */
export const LM = {
  top: 10, // dahi atas (garis tengah)
  chin: 152, // ujung dagu
  glabella: 9, // di antara alis
  subnasale: 2, // bawah hidung
  noseTip: 1,
  foreheadA: 54, // lebar dahi (alternatif: 103 ↔ 332)
  foreheadB: 284,
  cheekA: 234, // lebar tulang pipi (titik terluar wajah)
  cheekB: 454,
  jawA: 172, // lebar rahang (alternatif: 58 ↔ 288)
  jawB: 397,
  chinA: 148, // lebar dagu
  chinB: 377,
  eyeOuterA: 33,
  eyeOuterB: 263,
} as const

/** Pasangan titik kiri-kanan untuk menghitung simetri. */
export const SYMMETRY_PAIRS: Array<[number, number]> = [
  [33, 263], // sudut luar mata
  [133, 362], // sudut dalam mata
  [105, 334], // alis
  [70, 300], // ujung alis
  [54, 284], // dahi
  [234, 454], // pipi
  [48, 278], // cuping hidung
  [61, 291], // sudut bibir
  [172, 397], // rahang
  [148, 377], // dagu
  [93, 323], // pipi bawah
]

/** Perkiraan rasio (tinggi garis rambut→dagu) / (titik 10→dagu). */
export const FACE_HEIGHT_CALIBRATION = 1.2

export interface Ratios {
  R1: number // tinggi / lebar pipi
  R2: number // lebar dahi / lebar pipi
  R3: number // lebar rahang / lebar pipi
  R4: number // lebar dagu / lebar rahang
}

/** Profil ideal tiap bentuk wajah — ubah di sini untuk mengkalibrasi. */
export const SHAPE_PROFILES: Record<FaceShape, Ratios> = {
  oval: { R1: 1.45, R2: 0.82, R3: 0.775, R4: 0.22 },
  round: { R1: 1.15, R2: 0.82, R3: 0.855, R4: 0.24 },
  square: { R1: 1.2, R2: 0.87, R3: 0.925, R4: 0.27 },
  heart: { R1: 1.35, R2: 0.92, R3: 0.695, R4: 0.17 },
  oblong: { R1: 1.65, R2: 0.84, R3: 0.825, R4: 0.22 },
  diamond: { R1: 1.4, R2: 0.7, R3: 0.725, R4: 0.18 },
}

/** Bobot tiap rasio pada jarak Euclidean berbobot. */
export const RATIO_WEIGHTS: Ratios = { R1: 1, R2: 1.2, R3: 1.2, R4: 0.5 }

/** Ketajaman softmax: makin besar, persentase makin terpusat ke satu bentuk. */
export const SOFTMAX_K = 14

/** Batas level (skor minimal). */
export const LEVEL_THRESHOLDS: Array<[Level, number]> = [
  ['S', 90],
  ['A', 80],
  ['B', 70],
  ['C', 0],
]

/** Rentang tampilan skor wajah agar hasil prototype tidak terlalu rendah. */
export const DISPLAY_SCORE_MIN = 60
export const DISPLAY_SCORE_MAX = 98

/** Batas validasi pose. */
export const POSE_LIMITS = {
  /** |posisi hidung relatif terhadap tengah pipi| / lebar pipi */
  maxYawOffset: 0.1,
  /** Kemiringan garis mata (derajat) */
  maxRollDeg: 15,
  /** Lebar wajah minimal relatif terhadap lebar gambar */
  minFaceWidthRatio: 0.18,
}

// ---------------------------------------------------------------------------
// Utilitas
// ---------------------------------------------------------------------------

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const round2 = (v: number) => Math.round(v * 1000) / 1000

export function toPixels(landmarks: Point[], width: number, height: number): Point[] {
  return landmarks.map((p) => ({ x: p.x * width, y: p.y * height, z: (p.z ?? 0) * width }))
}

/**
 * Bulatkan persentase agar totalnya tepat 100 (metode sisa terbesar).
 */
export function normalizeToPercent<K extends string>(values: Record<K, number>): Record<K, number> {
  const keys = Object.keys(values) as K[]
  const total = keys.reduce((s, k) => s + Math.max(0, values[k]), 0)
  if (total <= 0) {
    const even = Math.floor(100 / keys.length)
    const out = {} as Record<K, number>
    keys.forEach((k, i) => (out[k] = even + (i < 100 - even * keys.length ? 1 : 0)))
    return out
  }
  const raw = keys.map((k) => ({ k, v: (Math.max(0, values[k]) / total) * 100 }))
  const floored = raw.map((r) => ({ ...r, f: Math.floor(r.v), rem: r.v - Math.floor(r.v) }))
  let remaining = 100 - floored.reduce((s, r) => s + r.f, 0)
  floored
    .slice()
    .sort((a, b) => b.rem - a.rem)
    .forEach((r) => {
      if (remaining > 0) {
        r.f += 1
        remaining -= 1
      }
    })
  const out = {} as Record<K, number>
  floored.forEach((r) => (out[r.k] = r.f))
  return out
}

// ---------------------------------------------------------------------------
// Pengukuran
// ---------------------------------------------------------------------------

export function computeMeasurements(px: Point[], imageWidth: number, imageHeight: number): Measurements {
  const top = px[LM.top]
  const chin = px[LM.chin]
  const rawHeight = dist(top, chin)
  const faceHeight = rawHeight * FACE_HEIGHT_CALIBRATION
  const foreheadWidth = dist(px[LM.foreheadA], px[LM.foreheadB])
  const cheekboneWidth = dist(px[LM.cheekA], px[LM.cheekB])
  const jawWidth = dist(px[LM.jawA], px[LM.jawB])
  const chinWidth = dist(px[LM.chinA], px[LM.chinB])

  // Proyeksikan titik ke sumbu wajah (10 → 152) agar tahan terhadap kemiringan kepala.
  const ux = (chin.x - top.x) / (rawHeight || 1)
  const uy = (chin.y - top.y) / (rawHeight || 1)
  const along = (p: Point) => (p.x - top.x) * ux + (p.y - top.y) * uy
  const hairlineExtra = faceHeight - rawHeight
  const upper = along(px[LM.glabella]) + hairlineExtra
  const middle = along(px[LM.subnasale]) - along(px[LM.glabella])
  const lower = rawHeight - along(px[LM.subnasale])

  const safe = (n: number, d: number) => (d > 0 ? n / d : 0)
  return {
    faceHeight: round2(faceHeight),
    foreheadWidth: round2(foreheadWidth),
    cheekboneWidth: round2(cheekboneWidth),
    jawWidth: round2(jawWidth),
    chinWidth: round2(chinWidth),
    ratios: {
      R1: round2(safe(faceHeight, cheekboneWidth)),
      R2: round2(safe(foreheadWidth, cheekboneWidth)),
      R3: round2(safe(jawWidth, cheekboneWidth)),
      R4: round2(safe(chinWidth, jawWidth)),
    },
    thirds: { upper: round2(upper), middle: round2(middle), lower: round2(lower) },
    imageWidth,
    imageHeight,
  }
}

// ---------------------------------------------------------------------------
// Bentuk wajah
// ---------------------------------------------------------------------------

export function shapeDistance(r: Ratios, profile: Ratios, w: Ratios = RATIO_WEIGHTS): number {
  return Math.sqrt(
    w.R1 * (r.R1 - profile.R1) ** 2 +
      w.R2 * (r.R2 - profile.R2) ** 2 +
      w.R3 * (r.R3 - profile.R3) ** 2 +
      w.R4 * (r.R4 - profile.R4) ** 2,
  )
}

/** Rasio → persentase tiap bentuk wajah (total 100). */
export function ratiosToShapeScores(r: Ratios, k: number = SOFTMAX_K): ShapeScores {
  const shapes = Object.keys(SHAPE_PROFILES) as FaceShape[]
  const distances = shapes.map((s) => shapeDistance(r, SHAPE_PROFILES[s]))
  const minD = Math.min(...distances) // stabilkan exp
  const weights = {} as Record<FaceShape, number>
  shapes.forEach((s, i) => (weights[s] = Math.exp(-k * (distances[i] - minD))))
  return normalizeToPercent(weights)
}

/** Urutkan bentuk dari persentase tertinggi; seri dipecah dengan urutan tetap. */
export function rankShapes(scores: ShapeScores): FaceShape[] {
  const order = Object.keys(SHAPE_PROFILES) as FaceShape[]
  return order.slice().sort((a, b) => scores[b] - scores[a] || order.indexOf(a) - order.indexOf(b))
}

// ---------------------------------------------------------------------------
// Skor
// ---------------------------------------------------------------------------

/**
 * Skor simetri 0–100.
 * Untuk tiap pasangan titik dihitung jarak ke garis tengah (10 → 152) lalu
 * log(kiri/kanan). Median log-rasio dikurangkan terlebih dahulu untuk
 * mengompensasi wajah yang sedikit menoleh (yaw menggeser semua pasangan
 * ke arah yang sama), sehingga yang tersisa adalah asimetri yang sesungguhnya.
 */
export function symmetryScore(px: Point[]): number {
  const a = px[LM.top]
  const b = px[LM.chin]
  const len = dist(a, b) || 1
  const lineDist = (p: Point) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len
  const logs: number[] = []
  for (const [l, r] of SYMMETRY_PAIRS) {
    const dl = lineDist(px[l])
    const dr = lineDist(px[r])
    if (dl > 1e-6 && dr > 1e-6) logs.push(Math.log(dl / dr))
  }
  if (logs.length === 0) return 0
  const sorted = logs.slice().sort((x, y) => x - y)
  const median = sorted[Math.floor(sorted.length / 2)]
  const meanAbs = logs.reduce((s, v) => s + Math.abs(v - median), 0) / logs.length
  return Math.round(clamp(100 - meanAbs * 400, 0, 100))
}

/** Skor proporsi 0–100: kedekatan R1 dengan 1.5 + keseimbangan tiga bagian wajah. */
export function proportionScore(ratios: Ratios, thirds: Measurements['thirds']): number {
  const r1Score = clamp(100 - (Math.abs(ratios.R1 - 1.5) / 1.5) * 150, 0, 100)
  const total = thirds.upper + thirds.middle + thirds.lower
  let thirdsScore = 0
  if (total > 0) {
    const dev =
      Math.abs(thirds.upper / total - 1 / 3) +
      Math.abs(thirds.middle / total - 1 / 3) +
      Math.abs(thirds.lower / total - 1 / 3)
    thirdsScore = clamp(100 - dev * 300, 0, 100)
  }
  return Math.round(0.5 * r1Score + 0.5 * thirdsScore)
}

export function computeFaceScore(symmetry: number, proportion: number): number {
  const raw = 0.5 * symmetry + 0.5 * proportion
  return Math.round(clamp(raw, DISPLAY_SCORE_MIN, DISPLAY_SCORE_MAX))
}

export function scoreToLevel(score: number): Level {
  for (const [level, min] of LEVEL_THRESHOLDS) if (score >= min) return level
  return 'C'
}

// ---------------------------------------------------------------------------
// Validasi pose
// ---------------------------------------------------------------------------

export class FaceAnalysisError extends Error {
  constructor(
    public code: 'NO_FACE' | 'MULTIPLE_FACES' | 'TURNED' | 'TILTED' | 'TOO_SMALL' | 'MODEL',
    message: string,
  ) {
    super(message)
    this.name = 'FaceAnalysisError'
  }
}

export function validatePose(px: Point[], imageWidth: number): void {
  const cheekA = px[LM.cheekA]
  const cheekB = px[LM.cheekB]
  const cheekWidth = dist(cheekA, cheekB)
  if (cheekWidth / imageWidth < POSE_LIMITS.minFaceWidthRatio) {
    throw new FaceAnalysisError('TOO_SMALL', 'Wajah terlalu kecil/jauh. Dekatkan wajah ke kamera hingga memenuhi panduan oval.')
  }
  // Yaw: posisi ujung hidung terhadap titik tengah kedua pipi.
  const midX = (cheekA.x + cheekB.x) / 2
  const midY = (cheekA.y + cheekB.y) / 2
  const axisX = (cheekB.x - cheekA.x) / cheekWidth
  const axisY = (cheekB.y - cheekA.y) / cheekWidth
  const nose = px[LM.noseTip]
  const offset = ((nose.x - midX) * axisX + (nose.y - midY) * axisY) / cheekWidth
  if (Math.abs(offset) > POSE_LIMITS.maxYawOffset) {
    throw new FaceAnalysisError('TURNED', 'Wajah terlalu menoleh. Hadapkan wajah lurus ke kamera lalu ulangi.')
  }
  // Roll: kemiringan garis mata.
  const e1 = px[LM.eyeOuterA]
  const e2 = px[LM.eyeOuterB]
  let roll = (Math.atan2(e2.y - e1.y, e2.x - e1.x) * 180) / Math.PI
  if (roll > 90) roll -= 180
  if (roll < -90) roll += 180
  if (Math.abs(roll) > POSE_LIMITS.maxRollDeg) {
    throw new FaceAnalysisError('TILTED', 'Kepala terlalu miring. Tegakkan kepala lalu ulangi.')
  }
}

// ---------------------------------------------------------------------------
// Analisis lengkap
// ---------------------------------------------------------------------------

export interface FaceAnalysisResult {
  faceShape: FaceShape
  shapeScores: ShapeScores
  faceScore: number
  symmetryScore: number
  proportionScore: number
  level: Level
  measurements: Measurements
}

/**
 * @param faces daftar wajah dari MediaPipe (masing-masing 478 landmark ternormalisasi)
 */
export function analyzeFaces(faces: Point[][], imageWidth: number, imageHeight: number): FaceAnalysisResult {
  if (!faces || faces.length === 0) {
    throw new FaceAnalysisError('NO_FACE', 'Wajah tidak terdeteksi. Pastikan wajah terlihat jelas, cukup cahaya, dan tidak tertutup.')
  }
  if (faces.length > 1) {
    throw new FaceAnalysisError('MULTIPLE_FACES', 'Terdeteksi lebih dari satu wajah. Pastikan hanya ada satu wajah di foto.')
  }
  const px = toPixels(faces[0], imageWidth, imageHeight)
  validatePose(px, imageWidth)

  const measurements = computeMeasurements(px, imageWidth, imageHeight)
  const shapeScores = ratiosToShapeScores(measurements.ratios)
  const faceShape = rankShapes(shapeScores)[0]
  const sym = symmetryScore(px)
  const prop = proportionScore(measurements.ratios, measurements.thirds)
  const faceScore = computeFaceScore(sym, prop)
  return {
    faceShape,
    shapeScores,
    faceScore,
    symmetryScore: sym,
    proportionScore: prop,
    level: scoreToLevel(faceScore),
    measurements,
  }
}
