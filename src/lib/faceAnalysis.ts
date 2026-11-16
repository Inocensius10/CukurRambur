/**
 * Analisis wajah CukurAI — v2 "Jujur & Terkalibrasi".
 *
 * Fungsi murni (tanpa DOM, tanpa angka acak) sehingga mudah dites.
 * Semua konstanta ada di ./faceConfig.ts.
 *
 * Alur:
 *  0. Landmark → koordinat metrik 3D (x·W, y·H, z·W) → koreksi perspektif kamera
 *     (selfie dekat membuat wajah tampak lebih panjang) → estimasi pose (penyelarasan
 *     Procrustes/Horn ke model kanonik MediaPipe) → frontalisasi (invers rotasi)
 *     → satuan IOD (jarak pusat iris).
 *  1. Fitur R1–R5.  2. z-score populasi.  3. Keanggotaan bentuk berbasis ciri.
 *  4. Simetri metode cermin.  5. Proporsi dari titik terdeteksi.  6. Skor & level.
 *  7. Validasi pose.  Multi-frame: median tiap metrik + simpangan baku antar-frame.
 */
import canonicalFace from './canonicalFace.json'
import { FACE_SHAPE_LABEL } from './constants'
import {
  ALGORITHM_VERSION,
  FACE_CONFIG,
  FACE_SHAPE_ORDER,
  type Confidence,
  type FaceConfig,
  type LevelV2,
  type ProportionKey,
  type RatioKey,
} from './faceConfig'
import type { FaceShape, Measurements, ShapeScores } from './types'

// ---------------------------------------------------------------------------
// Tipe
// ---------------------------------------------------------------------------

export interface Point {
  x: number
  y: number
  z?: number
}
export interface Vec3 {
  x: number
  y: number
  z: number
}
export type Mat3 = [[number, number, number], [number, number, number], [number, number, number]]
export interface Pose {
  yaw: number
  pitch: number
  roll: number
}

export type Ratios = Record<RatioKey, number>
export type ZScores = { z1: number; z2: number; z3: number; z4: number; z5: number }
export type ProportionValues = Record<ProportionKey, number>

/** Hasil pengukuran satu frame (sebelum dinilai). */
export interface FrameMetrics {
  ratios: Ratios
  /** Rata-rata jarak cermin kiri-kanan dalam satuan IOD. */
  aSymmetry: number
  proportions: ProportionValues
  pose: Pose
  /** Pose dari facial transformation matrix MediaPipe (hanya dicatat untuk verifikasi). */
  poseMediapipe: Pose | null
  /** Lebar/tinggi dalam satuan IOD. */
  widths: { faceHeight: number; foreheadWidth: number; cheekboneWidth: number; jawWidth: number; chinWidth: number }
  faceWidthRatio: number
  /** Perkiraan jarak kamera (cm) dari koreksi perspektif; null = tanpa perspektif. */
  distanceCm: number | null
}

/** Titik ternormalisasi (0..1) pada foto, untuk menggambar garis wajah. */
export type OverlayPoint = [number, number]
export interface FaceOverlay {
  /** lebar/tinggi foto */
  aspect: number
  /** Kontur wajah berurutan melingkar */
  contour: OverlayPoint[]
  /** Titik ukur: top, chin, foreheadA/B, cheekA/B, jawA/B, chinA/B */
  points: Record<'top' | 'chin' | 'foreheadA' | 'foreheadB' | 'cheekA' | 'cheekB' | 'jawA' | 'jawB' | 'chinA' | 'chinB', OverlayPoint>
}

/** Metrik inti yang cukup untuk menghitung semua skor (juga dipakai scripts/calibrate.ts). */
export interface CoreMetrics {
  ratios: Ratios
  aSymmetry: number
  proportions: ProportionValues
  /** Menentukan A_med simetri (foto tunggal lebih bergoyang). Default 'upload'. */
  source?: 'camera' | 'upload'
}

export interface ScoredMetrics {
  zScores: ZScores
  percentages: ShapeScores
  ranked: FaceShape[]
  gap: number
  symmetry: number
  proportion: number
  proportionDetails: Record<ProportionKey, { value: number; score: number }>
  balanceScore: number
  level: LevelV2
}

/** Disimpan ke kolom analyses.raw_metrics (untuk kalibrasi). */
export interface RawMetrics {
  algorithmVersion: typeof ALGORITHM_VERSION
  R1: number
  R2: number
  R3: number
  R4: number
  R5: number
  z1: number
  z2: number
  z3: number
  z4: number
  z5: number
  A_symmetry: number
  proportions: ProportionValues
  proportionScores: Record<ProportionKey, number>
  pose: Pose
  poseMediapipe: Pose | null
  frameCount: number
  validFrames: number
  frameStd: { R1: number; balance: number }
  source: 'camera' | 'upload'
  perspective: { applied: boolean; distanceCm: number | null }
  /** Garis wajah untuk ditampilkan di atas foto (v2.1+). */
  overlay: FaceOverlay | null
  shapeLabel: string
  confidence: Confidence
  uncertainty: number
  warnings: string[]
}

export interface FaceAnalysisResult {
  algorithmVersion: typeof ALGORITHM_VERSION
  shape: { primary: FaceShape; label: string; percentages: ShapeScores; confidence: Confidence }
  ratios: Ratios
  zScores: ZScores
  symmetry: number
  proportion: number
  proportionDetails: Record<ProportionKey, { value: number; score: number }>
  balanceScore: number
  uncertainty: number
  level: LevelV2
  pose: Pose
  warnings: string[]
  /** Untuk kolom analyses.measurements */
  measurements: Measurements
  /** Untuk kolom analyses.raw_metrics */
  rawMetrics: RawMetrics
}

export interface FrameInput {
  /** Daftar wajah dari MediaPipe (masing-masing 478 landmark ternormalisasi 0..1). */
  faces: Point[][]
  width: number
  height: number
  /** facialTransformationMatrixes[0].data (4×4 column-major), opsional. */
  matrix?: number[] | null
  /** false = jangan koreksi perspektif (mis. data sintetis tanpa perspektif). Default: otomatis. */
  perspective?: boolean
}

export type FaceErrorCode = 'NO_FACE' | 'MULTIPLE_FACES' | 'TOO_SMALL' | 'TURNED' | 'PITCHED' | 'TILTED' | 'MOVING' | 'MODEL'

export class FaceAnalysisError extends Error {
  constructor(
    public code: FaceErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'FaceAnalysisError'
  }
}

const ERROR_MESSAGES: Record<Exclude<FaceErrorCode, 'MODEL'>, string> = {
  NO_FACE: 'Wajah tidak terdeteksi. Pastikan wajah terlihat jelas, cukup cahaya, dan tidak tertutup.',
  MULTIPLE_FACES: 'Terdeteksi lebih dari satu wajah. Pastikan hanya ada satu wajah di foto.',
  TOO_SMALL: 'Wajah terlalu kecil/jauh. Dekatkan wajah ke kamera hingga memenuhi panduan oval.',
  TURNED: 'Wajah terlalu menoleh. Hadapkan wajah lurus ke kamera lalu ulangi.',
  PITCHED: 'Kepala terlalu menunduk atau mendongak. Tatap kamera sejajar mata lalu ulangi.',
  TILTED: 'Kepala terlalu miring. Tegakkan kepala lalu ulangi.',
  MOVING: 'Wajah bergerak, coba lagi dengan kepala diam.',
}
const fail = (code: Exclude<FaceErrorCode, 'MODEL'>) => new FaceAnalysisError(code, ERROR_MESSAGES[code])

export const POSE_WARNING = 'Hasil kurang akurat, coba posisi lebih lurus.'

// ---------------------------------------------------------------------------
// Utilitas matematika
// ---------------------------------------------------------------------------

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
const mul = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k })
export const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d
const deg = (rad: number) => (rad * 180) / Math.PI

export function median(values: number[]): number {
  if (values.length === 0) return NaN
  const s = values.slice().sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function stdDev(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1))
}

function centroid(pts: Vec3[]): Vec3 {
  const c = pts.reduce((acc, p) => add(acc, p), { x: 0, y: 0, z: 0 })
  return mul(c, 1 / pts.length)
}

const applyMat = (m: Mat3, p: Vec3): Vec3 => ({
  x: m[0][0] * p.x + m[0][1] * p.y + m[0][2] * p.z,
  y: m[1][0] * p.x + m[1][1] * p.y + m[1][2] * p.z,
  z: m[2][0] * p.x + m[2][1] * p.y + m[2][2] * p.z,
})
const transpose = (m: Mat3): Mat3 => [
  [m[0][0], m[1][0], m[2][0]],
  [m[0][1], m[1][1], m[2][1]],
  [m[0][2], m[1][2], m[2][2]],
]

/** Eigen-dekomposisi matriks simetris (metode Jacobi). vectors[i][k] = komponen i dari eigenvektor k. */
export function jacobiEigen(input: number[][]): { values: number[]; vectors: number[][] } {
  const n = input.length
  const a = input.map((r) => r.slice())
  const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2
    if (off < 1e-20) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-30) continue
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k][p]
          const akq = a[k][q]
          a[k][p] = c * akp - s * akq
          a[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k]
          const aqk = a[q][k]
          a[p][k] = c * apk - s * aqk
          a[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p]
          const vkq = v[k][q]
          v[k][p] = c * vkp - s * vkq
          v[k][q] = s * vkp + c * vkq
        }
      }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: v }
}

/**
 * Rotasi terbaik R sehingga R·(src − c_src) ≈ k·(dst − c_dst) (metode kuaternion Horn).
 */
export function bestFitRotation(src: Vec3[], dst: Vec3[]): Mat3 {
  const cs = centroid(src)
  const cd = centroid(dst)
  let Sxx = 0, Sxy = 0, Sxz = 0, Syx = 0, Syy = 0, Syz = 0, Szx = 0, Szy = 0, Szz = 0 // prettier-ignore
  for (let i = 0; i < src.length; i++) {
    const a = sub(src[i], cs)
    const b = sub(dst[i], cd)
    Sxx += a.x * b.x; Sxy += a.x * b.y; Sxz += a.x * b.z // prettier-ignore
    Syx += a.y * b.x; Syy += a.y * b.y; Syz += a.y * b.z // prettier-ignore
    Szx += a.z * b.x; Szy += a.z * b.y; Szz += a.z * b.z // prettier-ignore
  }
  const N = [
    [Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx],
    [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
    [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy],
    [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz],
  ]
  const { values, vectors } = jacobiEigen(N)
  let best = 0
  for (let i = 1; i < 4; i++) if (values[i] > values[best]) best = i
  const [w, x, y, z] = [vectors[0][best], vectors[1][best], vectors[2][best], vectors[3][best]]
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ]
}

/** R = Rz(roll)·Ry(yaw)·Rx(pitch) → sudut dalam derajat (x kanan, y bawah, z menjauh). */
export function rotationToEuler(R: Mat3): Pose {
  return {
    yaw: round(deg(Math.asin(clamp(-R[2][0], -1, 1))), 2),
    pitch: round(deg(Math.atan2(R[2][1], R[2][2])), 2),
    roll: round(deg(Math.atan2(R[1][0], R[0][0])), 2),
  }
}

/** Bagian rotasi dari facialTransformationMatrix MediaPipe (4×4 column-major). */
export function poseFromMediapipeMatrix(data: number[] | null | undefined): Pose | null {
  if (!data || data.length < 16) return null
  const col = (c: number): Vec3 => ({ x: data[c * 4], y: data[c * 4 + 1], z: data[c * 4 + 2] })
  const [c0, c1, c2] = [col(0), col(1), col(2)].map((v) => {
    const n = Math.hypot(v.x, v.y, v.z) || 1
    return mul(v, 1 / n)
  })
  const R: Mat3 = [
    [c0.x, c1.x, c2.x],
    [c0.y, c1.y, c2.y],
    [c0.z, c1.z, c2.z],
  ]
  return rotationToEuler(R)
}

// ---------------------------------------------------------------------------
// Langkah 0 — pose, frontalisasi, satuan
// ---------------------------------------------------------------------------

const CANONICAL: Vec3[] = (canonicalFace as number[][]).map(([x, y, z]) => ({ x, y, z }))

export function toMetric(landmarks: Point[], width: number, height: number): Vec3[] {
  return landmarks.map((p) => ({ x: p.x * width, y: p.y * height, z: (p.z ?? 0) * width }))
}

/** Skala yang dipakai saat membuat canonicalFace.json dari canonical_face_model.obj (cm → 0..1). */
const CANONICAL_SCALE = 0.4 / 15.33
/** Model kanonik dalam cm (x kanan, y bawah, z menjauhi kamera). */
const CANONICAL_CM: Vec3[] = CANONICAL.map((p) => ({ x: (p.x - 0.5) / CANONICAL_SCALE, y: (p.y - 0.5) / CANONICAL_SCALE, z: p.z / CANONICAL_SCALE }))

export interface PerspectiveEstimate {
  /** κ = 1/(jarak kamera − kedalaman rata-rata titik acuan), per cm. 0 = tanpa perspektif. */
  kappa: number
  /** Perkiraan jarak kamera ke wajah (cm); null bila tidak terdeteksi perspektif. */
  distanceCm: number | null
}

/**
 * Perkirakan kuatnya perspektif DARI WAJAH ITU SENDIRI — tanpa focal length dan tanpa skala z.
 *
 * Pada foto dekat, titik yang lebih dekat ke kamera (ujung hidung) tampak membesar dibanding
 * titik yang lebih jauh (sudut mata, pelipis) dengan faktor 1/(1 − κ·Δkedalaman). Kita cari κ
 * yang membuat titik-titik bagian dalam wajah paling cocok dengan model kanonik 3D MediaPipe
 * (kedalaman dari model, bukan dari z MediaPipe). Titik yang DIUKUR (pipi, dahi, rahang, dagu)
 * tidak dipakai agar bentuk wajah asli seseorang tidak ikut "dikoreksi".
 */
export function estimatePerspective(obs: Vec3[], R: Mat3, cfg: FaceConfig = FACE_CONFIG): PerspectiveEstimate {
  const A = cfg.perspective.anchors
  const Q = A.map((i) => applyMat(R, CANONICAL_CM[i]))
  const depth = Q.map((q) => -q.z) // positif = lebih dekat ke kamera
  const dBar = depth.reduce((a, b) => a + b, 0) / depth.length
  const O = A.map((i) => obs[i])
  const ox = O.reduce((a, p) => a + p.x, 0) / O.length
  const oy = O.reduce((a, p) => a + p.y, 0) / O.length

  const residual = (k: number) => {
    const P = Q.map((q, i) => {
      const m = 1 / (1 - k * (depth[i] - dBar))
      return { x: q.x * m, y: q.y * m }
    })
    const px = P.reduce((a, p) => a + p.x, 0) / P.length
    const py = P.reduce((a, p) => a + p.y, 0) / P.length
    let num = 0
    let den = 0
    P.forEach((p, i) => {
      num += (O[i].x - ox) * (p.x - px) + (O[i].y - oy) * (p.y - py)
      den += (p.x - px) ** 2 + (p.y - py) ** 2
    })
    const sc = den > 0 ? num / den : 0
    return P.reduce((e, p, i) => e + (O[i].x - ox - sc * (p.x - px)) ** 2 + (O[i].y - oy - sc * (p.y - py)) ** 2, 0)
  }

  // Pencarian grid lalu penghalusan golden-section pada [0, κmax]
  const kMax = cfg.perspective.maxKappa
  const steps = 60
  let best = 0
  let bestE = residual(0)
  for (let i = 1; i <= steps; i++) {
    const k = (kMax * i) / steps
    const e = residual(k)
    if (e < bestE) {
      bestE = e
      best = k
    }
  }
  let lo = Math.max(0, best - kMax / steps)
  let hi = Math.min(kMax, best + kMax / steps)
  const g = (Math.sqrt(5) - 1) / 2
  for (let it = 0; it < 30; it++) {
    const a = hi - g * (hi - lo)
    const b = lo + g * (hi - lo)
    if (residual(a) < residual(b)) hi = b
    else lo = a
  }
  const kappa = (lo + hi) / 2
  // Jarak dilaporkan ke ujung hidung (landmark 1), bukan ke pusat model kanonik
  const noseDepth = -applyMat(R, CANONICAL_CM[1]).z
  return { kappa, distanceCm: kappa > 1e-4 ? round(1 / kappa + dBar - noseDepth, 1) : null }
}

/** Hapus perbesaran perspektif dari semua titik (x, y) memakai κ dan kedalaman model kanonik. */
export function removePerspective(obs: Vec3[], R: Mat3, kappa: number, cfg: FaceConfig = FACE_CONFIG): Vec3[] {
  if (kappa <= 0) return obs
  const A = cfg.perspective.anchors
  const depthOf = (i: number) => -applyMat(R, CANONICAL_CM[i]).z
  const dBar = A.reduce((s, i) => s + depthOf(i), 0) / A.length
  const ox = A.reduce((s, i) => s + obs[i].x, 0) / A.length
  const oy = A.reduce((s, i) => s + obs[i].y, 0) / A.length
  return obs.map((p, i) => {
    const k = 1 - kappa * (depthOf(i) - dBar) // kebalikan dari perbesaran 1/(1 − κ·Δ)
    return { x: ox + (p.x - ox) * k, y: oy + (p.y - oy) * k, z: p.z }
  })
}

/** Ambil titik-titik garis wajah (koordinat foto asli, belum dikoreksi). */
export function extractOverlay(landmarks: Point[], width: number, height: number, cfg: FaceConfig = FACE_CONFIG): FaceOverlay {
  const L = cfg.landmarks
  const pt = (i: number): OverlayPoint => [round(landmarks[i].x, 4), round(landmarks[i].y, 4)]
  return {
    aspect: round(width / height, 4),
    contour: L.faceOval.map(pt),
    points: {
      top: pt(L.top),
      chin: pt(L.chin),
      foreheadA: pt(L.foreheadA),
      foreheadB: pt(L.foreheadB),
      cheekA: pt(L.cheekA),
      cheekB: pt(L.cheekB),
      jawA: pt(L.jawA),
      jawB: pt(L.jawB),
      chinA: pt(L.chinA),
      chinB: pt(L.chinB),
    },
  }
}

/** Estimasi rotasi kepala dengan menyelaraskan titik kaku ke model kanonik. */
export function estimatePose(pts: Vec3[], cfg: FaceConfig = FACE_CONFIG): { R: Mat3; pose: Pose } {
  const idx = cfg.landmarks.poseAnchors
  const R = bestFitRotation(
    idx.map((i) => CANONICAL[i]),
    idx.map((i) => pts[i]),
  )
  return { R, pose: rotationToEuler(R) }
}

/** Putar balik wajah agar menghadap lurus (invers rotasi terhadap pusat titik kaku). */
export function frontalize(pts: Vec3[], R: Mat3, cfg: FaceConfig = FACE_CONFIG): Vec3[] {
  const c = centroid(cfg.landmarks.poseAnchors.map((i) => pts[i]))
  const Rt = transpose(R)
  return pts.map((p) => add(applyMat(Rt, sub(p, c)), c))
}

// ---------------------------------------------------------------------------
// Langkah 1, 4, 5 — pengukuran satu frame
// ---------------------------------------------------------------------------

/** Sudut (derajat, 2D pada wajah yang sudah difrontalkan) di titik `at` antara arah ke a dan ke b. */
function angleAt(at: Vec3, a: Vec3, b: Vec3): number {
  const u = { x: a.x - at.x, y: a.y - at.y }
  const v = { x: b.x - at.x, y: b.y - at.y }
  return deg(Math.atan2(Math.abs(u.x * v.y - u.y * v.x), u.x * v.x + u.y * v.y))
}

/** Garis tengah wajah 2D (least squares): titik pusat + arah (eigenvektor varians terbesar). */
export function fitMidLine(pts: Vec3[]): { point: Vec3; dir: { x: number; y: number } } {
  const c = centroid(pts)
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (const p of pts) {
    const dx = p.x - c.x
    const dy = p.y - c.y
    sxx += dx * dx
    sxy += dx * dy
    syy += dy * dy
  }
  const { values, vectors } = jacobiEigen([
    [sxx, sxy],
    [sxy, syy],
  ])
  const k = values[0] >= values[1] ? 0 : 1
  const len = Math.hypot(vectors[0][k], vectors[1][k]) || 1
  return { point: c, dir: { x: vectors[0][k] / len, y: vectors[1][k] / len } }
}

/**
 * Langkah 4 — rata-rata jarak (satuan IOD) antara titik kiri yang dicerminkan terhadap garis
 * tengah dan titik kanan. Dihitung 2D pada wajah yang sudah difrontalkan: kedalaman z dari
 * MediaPipe adalah komponen paling bergoyang dan bukan bagian dari simetri yang terlihat.
 */
export function mirrorAsymmetry(pts: Vec3[], iod: number, cfg: FaceConfig = FACE_CONFIG): number {
  const line = fitMidLine(cfg.landmarks.midline.map((i) => pts[i]))
  const mirror = (p: Vec3) => {
    const vx = p.x - line.point.x
    const vy = p.y - line.point.y
    const t = vx * line.dir.x + vy * line.dir.y
    return { x: line.point.x + 2 * t * line.dir.x - vx, y: line.point.y + 2 * t * line.dir.y - vy }
  }
  const pairs = cfg.landmarks.symmetryPairs
  const total = pairs.reduce((s, [l, r]) => {
    const m = mirror(pts[l])
    return s + Math.hypot(m.x - pts[r].x, m.y - pts[r].y)
  }, 0)
  return total / pairs.length / (iod || 1)
}

/** Wajah yang sudah divalidasi, dikoreksi perspektif, dan difrontalkan. */
export interface PreparedFace {
  points: Vec3[]
  pose: Pose
  poseMediapipe: Pose | null
  faceWidthRatio: number
  perspective: PerspectiveEstimate
}

/**
 * Langkah 0 + 7: validasi ukuran & pose, koreksi perspektif (otomatis dari wajah), frontalisasi.
 * Melempar FaceAnalysisError bila foto harus diulang.
 */
export function prepareFace(
  landmarks: Point[],
  width: number,
  height: number,
  opts: { matrix?: number[] | null; perspective?: boolean } = {},
  cfg: FaceConfig = FACE_CONFIG,
): PreparedFace {
  const L = cfg.landmarks
  const metric = toMetric(landmarks, width, height)
  const faceWidthRatio = Math.hypot(metric[L.cheekA].x - metric[L.cheekB].x, metric[L.cheekA].y - metric[L.cheekB].y) / width
  if (faceWidthRatio < cfg.validation.minFaceWidthRatio) throw fail('TOO_SMALL')

  // Iterasi: rotasi dari titik terdistorsi sedikit salah (pitch palsu ±2–4°) → perkirakan κ →
  // koreksi → perkirakan rotasi lagi dari wajah terkoreksi → ulangi. 3 putaran sudah konvergen.
  let { R, pose } = estimatePose(metric, cfg)
  let perspective: PerspectiveEstimate = { kappa: 0, distanceCm: null }
  let corrected = metric
  if (cfg.perspective.enabled && opts.perspective !== false) {
    for (let iter = 0; iter < 3; iter++) {
      perspective = estimatePerspective(metric, R, cfg)
      corrected = removePerspective(metric, R, perspective.kappa, cfg)
      ;({ R, pose } = estimatePose(corrected, cfg))
    }
  }

  const v = cfg.validation
  if (Math.abs(pose.yaw) > v.maxYaw) throw fail('TURNED')
  if (Math.abs(pose.pitch) > v.maxPitch) throw fail('PITCHED')
  if (Math.abs(pose.roll) > v.maxRoll) throw fail('TILTED')

  return {
    points: frontalize(corrected, R, cfg),
    pose,
    poseMediapipe: poseFromMediapipeMatrix(opts.matrix),
    faceWidthRatio,
    perspective: { kappa: round(perspective.kappa, 5), distanceCm: perspective.distanceCm },
  }
}

/** Langkah 1, 4, 5 — semua ukuran dari wajah yang sudah difrontalkan (2D, tampak depan). */
export function metricsFromPoints(p: Vec3[], cfg: FaceConfig = FACE_CONFIG): Pick<FrameMetrics, 'ratios' | 'aSymmetry' | 'proportions' | 'widths'> {
  const L = cfg.landmarks
  const d = (a: number, b: number) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y)
  const iod = d(L.irisA, L.irisB) || 1
  const H = d(L.top, L.chin) // tanpa ×1,2 — hanya titik yang terdeteksi
  const wForehead = d(L.foreheadA, L.foreheadB)
  const wCheek = d(L.cheekA, L.cheekB)
  const wJaw = d(L.jawA, L.jawB)
  const wChin = d(L.chinA, L.chinB)
  const jawAngle = (angleAt(p[L.jawA], p[L.cheekA], p[L.chin]) + angleAt(p[L.jawB], p[L.cheekB], p[L.chin])) / 2
  const interEye = d(L.endocanthionA, L.endocanthionB)
  const eyeWidth = (d(L.exocanthionA, L.endocanthionA) + d(L.exocanthionB, L.endocanthionB)) / 2
  const noseWidth = d(L.alareA, L.alareB)
  const R1 = H / wCheek
  return {
    ratios: { R1, R2: wForehead / wCheek, R3: wJaw / wCheek, R4: wChin / wJaw, R5: jawAngle },
    aSymmetry: mirrorAsymmetry(p, iod, cfg),
    proportions: {
      P1: d(L.glabella, L.subnasale) / d(L.subnasale, L.chin),
      P2: d(L.subnasale, L.upperLipInner) / d(L.lowerLipInner, L.chin),
      P3: interEye / eyeWidth,
      P4: noseWidth / interEye,
      P5: d(L.mouthA, L.mouthB) / noseWidth,
      P6: R1,
    },
    widths: {
      faceHeight: H / iod,
      foreheadWidth: wForehead / iod,
      cheekboneWidth: wCheek / iod,
      jawWidth: wJaw / iod,
      chinWidth: wChin / iod,
    },
  }
}

/** Ukur satu wajah (prepareFace + metricsFromPoints). */
export function measureFace(
  landmarks: Point[],
  width: number,
  height: number,
  opts: { matrix?: number[] | null; perspective?: boolean } = {},
  cfg: FaceConfig = FACE_CONFIG,
): FrameMetrics {
  const prep = prepareFace(landmarks, width, height, opts, cfg)
  return {
    ...metricsFromPoints(prep.points, cfg),
    pose: prep.pose,
    poseMediapipe: prep.poseMediapipe,
    faceWidthRatio: prep.faceWidthRatio,
    distanceCm: prep.perspective.distanceCm,
  }
}

/**
 * Gabungkan beberapa frame menjadi SATU wajah: tiap frame dipusatkan & dibagi IOD, lalu
 * diambil median per titik. Goyangan landmark antar-frame saling meniadakan sehingga tidak
 * lagi terhitung sebagai asimetri palsu.
 */
export function medianFace(faces: Vec3[][], cfg: FaceConfig = FACE_CONFIG): Vec3[] {
  const L = cfg.landmarks
  const normalized = faces.map((p) => {
    const c = centroid(cfg.landmarks.poseAnchors.map((i) => p[i]))
    const iod = Math.hypot(p[L.irisA].x - p[L.irisB].x, p[L.irisA].y - p[L.irisB].y) || 1
    return p.map((q) => ({ x: (q.x - c.x) / iod, y: (q.y - c.y) / iod, z: (q.z - c.z) / iod }))
  })
  return normalized[0].map((_, i) => ({
    x: median(normalized.map((f) => f[i].x)),
    y: median(normalized.map((f) => f[i].y)),
    z: median(normalized.map((f) => f[i].z)),
  }))
}

// ---------------------------------------------------------------------------
// Langkah 2, 3 — z-score & keanggotaan bentuk
// ---------------------------------------------------------------------------

export function toZScores(r: Ratios, cfg: FaceConfig = FACE_CONFIG): ZScores {
  const z = (k: RatioKey) => (r[k] - cfg.population[k].mu) / cfg.population[k].sigma
  return { z1: z('R1'), z2: z('R2'), z3: z('R3'), z4: z('R4'), z5: z('R5') }
}

/** Keanggotaan mentah tiap bentuk (belum dinormalisasi). */
export function shapeMemberships(z: ZScores, cfg: FaceConfig = FACE_CONFIG): ShapeScores {
  const r = cfg.shapeRules
  const s = (x: number) => 1 / (1 + Math.exp(-r.sigmoidSlope * x))
  const oblong = s(z.z1 - r.lonjongZ1)
  const round_ = s(-z.z1 - r.bulatZ1) * s(z.z3) * s(z.z5)
  const square = s(z.z3 - r.kotakZ3) * s(r.kotakZ1 - z.z1) * s(-z.z5)
  const heart = s(z.z2 - r.hatiZ2) * s(-z.z3 - r.hatiZ3) * s(-z.z4)
  const diamond = s(-z.z2 - r.diamondZ2) * s(-z.z3 - r.diamondZ3)
  const norm = Math.sqrt(z.z1 ** 2 + z.z2 ** 2 + z.z3 ** 2 + z.z4 ** 2 + z.z5 ** 2)
  const oval = (1 - Math.max(oblong, round_, square, heart, diamond)) * Math.exp(-0.5 * (norm / (Math.sqrt(5) * r.ovalSpread)) ** 2)
  return { oval, round: round_, square, heart, oblong, diamond }
}

/** Bulatkan persentase agar totalnya tepat 100 (metode sisa terbesar). */
export function normalizeToPercent<K extends string>(values: Record<K, number>): Record<K, number> {
  const keys = Object.keys(values) as K[]
  const total = keys.reduce((s, k) => s + Math.max(0, values[k]), 0)
  const out = {} as Record<K, number>
  if (total <= 0 || !Number.isFinite(total)) {
    const even = Math.floor(100 / keys.length)
    keys.forEach((k, i) => (out[k] = even + (i < 100 - even * keys.length ? 1 : 0)))
    return out
  }
  const parts = keys.map((k) => {
    const v = (Math.max(0, values[k]) / total) * 100
    return { k, f: Math.floor(v), rem: v - Math.floor(v) }
  })
  let remaining = 100 - parts.reduce((s, p) => s + p.f, 0)
  parts
    .slice()
    .sort((a, b) => b.rem - a.rem)
    .forEach((p) => {
      if (remaining > 0) {
        p.f += 1
        remaining -= 1
      }
    })
  parts.forEach((p) => (out[p.k] = p.f))
  return out
}

/** Urutkan bentuk dari persentase tertinggi; seri dipecah dengan urutan tetap. */
export function rankShapes(scores: ShapeScores): FaceShape[] {
  return FACE_SHAPE_ORDER.slice().sort((a, b) => scores[b] - scores[a] || FACE_SHAPE_ORDER.indexOf(a) - FACE_SHAPE_ORDER.indexOf(b))
}

export function confidenceFromGap(gap: number, cfg: FaceConfig = FACE_CONFIG): Confidence {
  return gap >= cfg.confidence.highGap ? 'tinggi' : gap >= cfg.confidence.mediumGap ? 'sedang' : 'rendah'
}

export function downgradeConfidence(c: Confidence): Confidence {
  return c === 'tinggi' ? 'sedang' : 'rendah'
}

export function shapeLabel(ranked: FaceShape[], confidence: Confidence): string {
  return confidence === 'rendah' ? `Kombinasi ${FACE_SHAPE_LABEL[ranked[0]]}–${FACE_SHAPE_LABEL[ranked[1]]}` : FACE_SHAPE_LABEL[ranked[0]]
}

// ---------------------------------------------------------------------------
// Langkah 4–6 — skor
// ---------------------------------------------------------------------------

export function symmetryScore(aSymmetry: number, cfg: FaceConfig = FACE_CONFIG, source: 'camera' | 'upload' = 'upload'): number {
  const x = aSymmetry / cfg.symmetry.aMedian[source]
  return 100 * Math.exp(-cfg.symmetry.k * x * x)
}

export function proportionScores(values: ProportionValues, cfg: FaceConfig = FACE_CONFIG): Record<ProportionKey, { value: number; score: number }> {
  const out = {} as Record<ProportionKey, { value: number; score: number }>
  for (const key of Object.keys(cfg.proportions) as ProportionKey[]) {
    const spec = cfg.proportions[key]
    const ideal = spec.ideal === 'muR1' ? cfg.population.R1.mu : spec.ideal
    const sigma = spec.sigma === 'sigmaR1' ? cfg.population.R1.sigma : spec.sigma
    const score = 100 * Math.exp(-0.5 * ((values[key] - ideal) / sigma) ** 2)
    out[key] = { value: round(values[key]), score: round(score, 1) }
  }
  return out
}

export function levelFor(balance: number, symmetry: number, proportion: number, cfg: FaceConfig = FACE_CONFIG): LevelV2 {
  const l = cfg.levels
  if (balance >= l.sempurna.score && symmetry >= l.sempurna.symmetry && proportion >= l.sempurna.proportion) return 'Sempurna'
  if (balance >= l.S) return 'S'
  if (balance >= l.A) return 'A'
  if (balance >= l.B) return 'B'
  if (balance >= l.C) return 'C'
  return 'D'
}

/** Hitung semua skor dari metrik inti (murni; dipakai juga oleh scripts/calibrate.ts). */
export function scoreMetrics(m: CoreMetrics, cfg: FaceConfig = FACE_CONFIG): ScoredMetrics {
  const zScores = toZScores(m.ratios, cfg)
  const percentages = normalizeToPercent(shapeMemberships(zScores, cfg))
  const ranked = rankShapes(percentages)
  const symmetry = symmetryScore(m.aSymmetry, cfg, m.source ?? 'upload')
  const proportionDetails = proportionScores(m.proportions, cfg)
  const details = Object.values(proportionDetails)
  const proportion = details.reduce((s, d) => s + d.score, 0) / details.length
  const balanceScore = cfg.balance.symmetryWeight * symmetry + cfg.balance.proportionWeight * proportion
  return {
    zScores,
    percentages,
    ranked,
    gap: percentages[ranked[0]] - percentages[ranked[1]],
    symmetry,
    proportion,
    proportionDetails,
    balanceScore,
    level: levelFor(balanceScore, symmetry, proportion, cfg),
  }
}

// ---------------------------------------------------------------------------
// Multi-frame & hasil akhir
// ---------------------------------------------------------------------------

function medianRecord<K extends string>(records: Array<Record<K, number>>): Record<K, number> {
  const keys = Object.keys(records[0]) as K[]
  const out = {} as Record<K, number>
  keys.forEach((k) => (out[k] = median(records.map((r) => r[k]))))
  return out
}

/**
 * Analisis lengkap dari satu atau beberapa frame.
 * @param source 'camera' (multi-frame) atau 'upload' (satu foto)
 */
export function analyzeFrames(frames: FrameInput[], source: 'camera' | 'upload', cfg: FaceConfig = FACE_CONFIG): FaceAnalysisResult {
  if (frames.length === 0) throw fail('NO_FACE')
  const valid: FrameMetrics[] = []
  const prepared: PreparedFace[] = []
  const errors: FaceAnalysisError[] = []
  let overlay: FaceOverlay | null = null
  for (const f of frames) {
    try {
      if (!f.faces || f.faces.length === 0) throw fail('NO_FACE')
      if (f.faces.length > 1) throw fail('MULTIPLE_FACES')
      const prep = prepareFace(f.faces[0], f.width, f.height, { matrix: f.matrix, perspective: f.perspective }, cfg)
      prepared.push(prep)
      valid.push({
        ...metricsFromPoints(prep.points, cfg),
        pose: prep.pose,
        poseMediapipe: prep.poseMediapipe,
        faceWidthRatio: prep.faceWidthRatio,
        distanceCm: prep.perspective.distanceCm,
      })
      // Garis wajah diambil dari frame valid pertama (frame pertama ≈ saat foto utama diambil)
      overlay ??= extractOverlay(f.faces[0], f.width, f.height, cfg)
    } catch (err) {
      if (err instanceof FaceAnalysisError) errors.push(err)
      else throw err
    }
  }
  const needed = Math.max(1, Math.ceil(frames.length * cfg.multiFrame.minValidFraction))
  if (valid.length < needed) {
    // Laporkan alasan yang paling sering muncul
    const counts = new Map<FaceErrorCode, number>()
    errors.forEach((e) => counts.set(e.code, (counts.get(e.code) ?? 0) + 1))
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    throw errors.find((e) => e.code === top[0])!
  }

  const r1Std = stdDev(valid.map((v) => v.ratios.R1))
  if (valid.length >= 2 && r1Std > cfg.multiFrame.maxFrameStd.R1) throw fail('MOVING')

  // Semua ukuran dihitung dari SATU wajah median (bukan median dari ukuran tiap frame)
  const merged = metricsFromPoints(prepared.length > 1 ? medianFace(prepared.map((p) => p.points), cfg) : prepared[0].points, cfg)
  // Satu frame (upload) → A_med upload; beberapa frame digabung (kamera) → A_med kamera
  const core: CoreMetrics = {
    ratios: merged.ratios,
    aSymmetry: merged.aSymmetry,
    proportions: merged.proportions,
    source: prepared.length > 1 ? 'camera' : 'upload',
  }
  const scored = scoreMetrics(core, cfg)
  const balanceStd = stdDev(valid.map((v) => scoreMetrics({ ...v, source: 'upload' }, cfg).balanceScore))
  const uncertainty = valid.length >= 2 ? Math.max(1, Math.round(balanceStd)) : cfg.singleFrameUncertainty.balance

  const pose = medianRecord(valid.map((v) => v.pose)) as Pose
  const mpPoses = valid.map((v) => v.poseMediapipe).filter((p): p is Pose => p !== null)
  const poseMediapipe = mpPoses.length ? (medianRecord(mpPoses) as Pose) : null
  const widths = merged.widths

  let confidence = confidenceFromGap(scored.gap, cfg)
  const warnings: string[] = []
  const w = cfg.validation.warnAngle
  if (Math.abs(pose.yaw) >= w || Math.abs(pose.pitch) >= w || Math.abs(pose.roll) >= w) {
    confidence = downgradeConfidence(confidence)
    warnings.push(POSE_WARNING)
  }
  const label = shapeLabel(scored.ranked, confidence)
  const balanceScore = Math.round(scored.balanceScore)
  const symmetry = Math.round(scored.symmetry)
  const proportion = Math.round(scored.proportion)
  const ratios = Object.fromEntries(Object.entries(core.ratios).map(([k, v]) => [k, round(v)])) as Ratios
  const zScores = Object.fromEntries(Object.entries(scored.zScores).map(([k, v]) => [k, round(v, 3)])) as ZScores
  const proportionScoreMap = Object.fromEntries(
    Object.entries(scored.proportionDetails).map(([k, v]) => [k, v.score]),
  ) as Record<ProportionKey, number>

  return {
    algorithmVersion: ALGORITHM_VERSION,
    shape: { primary: scored.ranked[0], label, percentages: scored.percentages, confidence },
    ratios,
    zScores,
    symmetry,
    proportion,
    proportionDetails: scored.proportionDetails,
    balanceScore,
    uncertainty,
    level: scored.level,
    pose,
    warnings,
    measurements: {
      faceHeight: round(widths.faceHeight),
      foreheadWidth: round(widths.foreheadWidth),
      cheekboneWidth: round(widths.cheekboneWidth),
      jawWidth: round(widths.jawWidth),
      chinWidth: round(widths.chinWidth),
      unit: 'IOD',
      ratios,
      imageWidth: frames[0].width,
      imageHeight: frames[0].height,
    },
    rawMetrics: {
      algorithmVersion: ALGORITHM_VERSION,
      ...ratios,
      ...zScores,
      A_symmetry: round(core.aSymmetry, 5),
      proportions: Object.fromEntries(Object.entries(core.proportions).map(([k, v]) => [k, round(v)])) as ProportionValues,
      proportionScores: proportionScoreMap,
      pose,
      poseMediapipe,
      frameCount: frames.length,
      validFrames: valid.length,
      frameStd: { R1: round(r1Std, 5), balance: round(balanceStd, 3) },
      source,
      perspective: { applied: valid[0].distanceCm !== null, distanceCm: median(valid.map((v) => v.distanceCm ?? NaN).filter(Number.isFinite)) || null },
      overlay,
      shapeLabel: label,
      confidence,
      uncertainty,
      warnings,
    },
  }
}
