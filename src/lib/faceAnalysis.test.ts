import { describe, expect, it } from 'vitest'
import canonical from './canonicalFace.json'
import {
  FaceAnalysisError,
  POSE_WARNING,
  analyzeFrames,
  estimatePerspective,
  estimatePose,
  toMetric,
  levelFor,
  measureFace,
  normalizeToPercent,
  rankShapes,
  scoreMetrics,
  shapeLabel,
  type CoreMetrics,
  type FrameInput,
  type Point,
} from './faceAnalysis'
import { ALGORITHM_VERSION, FACE_CONFIG, type FaceConfig, type LevelV2, type ProportionKey } from './faceConfig'
import type { FaceShape } from './types'

// ---------------------------------------------------------------------------
// Config acuan untuk menguji LOGIKA rumus. Wajah sintetis dibuat dari model kanonik MediaPipe,
// jadi μ = ukuran wajah kanonik dan σ/ideal = nilai spesifikasi. Config PRODUKSI (faceConfig.ts)
// dikalibrasi dari scan nyata — di sana model kanonik justru tergolong wajah panjang.
// ---------------------------------------------------------------------------
const TEST_CFG: FaceConfig = {
  ...FACE_CONFIG,
  population: {
    R1: { mu: 1.1525, sigma: 0.07 },
    R2: { mu: 0.8193, sigma: 0.04 },
    R3: { mu: 0.7751, sigma: 0.045 },
    R4: { mu: 0.2177, sigma: 0.03 },
    R5: { mu: 132.19, sigma: 6 },
  },
  symmetry: { ...FACE_CONFIG.symmetry, aMedian: { camera: 0.04, upload: 0.04 } },
  proportions: {
    P1: { ideal: 1.0, sigma: 0.1, label: 'P1' },
    P2: { ideal: 0.5, sigma: 0.08, label: 'P2' },
    P3: { ideal: 1.0, sigma: 0.12, label: 'P3' },
    P4: { ideal: 1.0, sigma: 0.12, label: 'P4' },
    P5: { ideal: 1.5, sigma: 0.15, label: 'P5' },
    P6: { ideal: 'muR1', sigma: 'sigmaR1', label: 'P6' },
  },
}

// ---------------------------------------------------------------------------
// Helper wajah sintetis (dibuat dari landmark kanonik MediaPipe, 1000×1000 px)
// ---------------------------------------------------------------------------

const BASE: Point[] = (canonical as number[][]).map(([x, y, z]) => ({ x, y, z }))
const Y_NOSE = BASE[1].y
const Y_EYES = BASE[168].y
const Y_CHIN = BASE[152].y
const IOD = Math.hypot(BASE[473].x - BASE[468].x, BASE[473].y - BASE[468].y)

type Transform = (p: Point) => Point
const vScale =
  (k: number): Transform =>
  (p) => ({ ...p, y: 0.5 + (p.y - 0.5) * k })
/** Skala horizontal titik di bawah y0; faktor bisa bergantung kedalaman t (0 di y0, 1 di dagu). */
const xBelow =
  (y0: number, f: (t: number) => number): Transform =>
  (p) => (p.y <= y0 ? p : { ...p, x: 0.5 + (p.x - 0.5) * f((p.y - y0) / (Y_CHIN - y0)) })
const xAbove =
  (y0: number, k: number): Transform =>
  (p) => (p.y >= y0 ? p : { ...p, x: 0.5 + (p.x - 0.5) * k })
/** Rotasi 3D terhadap pusat (0.5, 0.5, 0): yaw (sumbu y), pitch (sumbu x), roll (sumbu z). */
const rotate = (yawDeg: number, pitchDeg = 0, rollDeg = 0): Transform => {
  const [a, b, c] = [yawDeg, pitchDeg, rollDeg].map((d) => (d * Math.PI) / 180)
  return (p) => {
    let x = p.x - 0.5
    let y = p.y - 0.5
    let z = p.z ?? 0
    ;[x, z] = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)] // yaw
    ;[y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)] // pitch
    ;[x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)] // roll
    return { x: x + 0.5, y: y + 0.5, z }
  }
}
const make = (...fs: Transform[]) => BASE.map((p) => fs.reduce((q, f) => f(q), p))
/** Wajah sintetis dibuat tanpa perspektif → koreksi perspektif dimatikan (kamera ortografis). */
const ORTHO = { perspective: false }
const frame = (pts: Point[]): FrameInput => ({ faces: [pts], width: 1000, height: 1000, ...ORTHO })
const analyze = (pts: Point[]) => analyzeFrames([frame(pts)], 'upload', TEST_CFG)
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)

/** PRNG deterministik (mulberry32) + Box–Muller → hasil test selalu sama. */
function rng(seed: number) {
  let s = seed >>> 0
  const uniform = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const normal = () => Math.sqrt(-2 * Math.log(uniform() || 1e-12)) * Math.cos(2 * Math.PI * uniform())
  return { uniform, normal }
}

// ---------------------------------------------------------------------------
// 1. Wajah kanonik
// ---------------------------------------------------------------------------

describe('1. wajah kanonik MediaPipe', () => {
  const r = analyze(BASE)

  it('Oval, z-score ≈ 0, simetri ≥ 98', () => {
    expect(r.shape.primary).toBe('oval')
    Object.values(r.zScores).forEach((z) => expect(Math.abs(z)).toBeLessThan(0.05))
    expect(r.symmetry).toBeGreaterThanOrEqual(98)
    expect(r.algorithmVersion).toBe(ALGORITHM_VERSION)
    expect(r.pose.yaw).toBeCloseTo(0, 1)
  })

  it('skor keseimbangan tidak lagi otomatis 96 dan berada di rentang penuh 0–100', () => {
    console.log(`[kanonik] skor=${r.balanceScore} ± ${r.uncertainty}, simetri=${r.symmetry}, proporsi=${r.proportion}, level=${r.level}`)
    console.log('[kanonik] proporsi:', JSON.stringify(r.proportionDetails))
    expect(r.balanceScore).not.toBe(96)
    expect(r.balanceScore).toBeGreaterThanOrEqual(0)
    expect(r.balanceScore).toBeLessThanOrEqual(100)
    expect(r.uncertainty).toBe(FACE_CONFIG.singleFrameUncertainty.balance)
  })
})

// ---------------------------------------------------------------------------
// 2. Wajah sintetis
// ---------------------------------------------------------------------------

describe('2. wajah sintetis → bentuk yang benar', () => {
  const cases: Array<[string, Point[], FaceShape[]]> = [
    ['diregangkan vertikal 15%', make(vScale(1.15)), ['oblong']],
    ['dimampatkan 12% + rahang dilebarkan', make(vScale(0.88), xBelow(Y_NOSE, () => 1.08)), ['round', 'square']],
    ['rahang dilebarkan & dipertajam', make(xBelow(Y_NOSE, (t) => 1 + 0.18 * t)), ['square']],
    ['dahi lebar, rahang & dagu sempit', make(xAbove(Y_EYES, 1.1), xBelow(Y_NOSE, (t) => 1 - 0.14 * t)), ['heart']],
    ['dahi & rahang dipersempit', make(xAbove(Y_EYES, 0.9), xBelow(Y_NOSE, () => 0.9)), ['diamond']],
  ]
  it.each(cases)('%s', (_name, pts, expected) => {
    const r = analyze(pts)
    expect(expected).toContain(r.shape.primary)
    expect(sum(r.shape.percentages)).toBe(100)
  })
})

// ---------------------------------------------------------------------------
// 3. Asimetri buatan
// ---------------------------------------------------------------------------

describe('3. asimetri buatan', () => {
  // Spesifikasi: geser 3% IOD dengan A_med 0,025 (= 1,2 × A_med). A_med kini 0,04, jadi pergeseran
  // dinyatakan relatif: 1,25 × A_med → harus jelas terdeteksi (simetri < 60).
  it('geser sisi kiri 1,25 × A_med ke luar → simetri < 60 (median tidak lagi menyembunyikan asimetri)', () => {
    const shift = 1.25 * TEST_CFG.symmetry.aMedian.upload * IOD
    const shifted = BASE.map((p) => (p.x < 0.5 - 1e-6 ? { ...p, x: p.x - shift } : p))
    const r = analyze(shifted)
    console.log(`[asimetri] simetri=${r.symmetry}`)
    expect(r.symmetry).toBeLessThan(60)
    expect(analyze(BASE).symmetry - r.symmetry).toBeGreaterThan(30)
  })
})

// ---------------------------------------------------------------------------
// 4. Pose & validasi
// ---------------------------------------------------------------------------

describe('4. pose', () => {
  it('yaw 10° lalu difrontalkan → rasio berbeda < 2% dan yaw terdeteksi ≈ 10°', () => {
    const straight = measureFace(BASE, 1000, 1000, ORTHO, TEST_CFG)
    const turned = measureFace(make(rotate(10)), 1000, 1000, ORTHO, TEST_CFG)
    expect(Math.abs(Math.abs(turned.pose.yaw) - 10)).toBeLessThan(0.5)
    for (const k of ['R1', 'R2', 'R3', 'R4', 'R5'] as const) {
      expect(Math.abs(turned.ratios[k] / straight.ratios[k] - 1)).toBeLessThan(0.02)
    }
  })

  it('pitch & roll terdeteksi dengan benar', () => {
    expect(Math.abs(measureFace(make(rotate(0, 8)), 1000, 1000, ORTHO, TEST_CFG).pose.pitch)).toBeCloseTo(8, 0)
    expect(Math.abs(measureFace(make(rotate(0, 0, 7)), 1000, 1000, ORTHO, TEST_CFG).pose.roll)).toBeCloseTo(7, 0)
  })

  it('menolak yaw > 12°, pitch > 12°, roll > 10°', () => {
    expect(() => analyze(make(rotate(15)))).toThrow(/menoleh/)
    expect(() => analyze(make(rotate(0, 15)))).toThrow(/menunduk|mendongak/)
    expect(() => analyze(make(rotate(0, 0, 12)))).toThrow(/miring/)
  })

  it('sudut 6–12° tetap diproses tapi keyakinan turun dan ada peringatan', () => {
    const straight = analyze(BASE)
    const r = analyze(make(rotate(8)))
    expect(r.warnings).toContain(POSE_WARNING)
    const order = ['tinggi', 'sedang', 'rendah']
    expect(order.indexOf(r.shape.confidence)).toBe(Math.min(2, order.indexOf(straight.shape.confidence) + 1))
  })

  it('menolak tanpa wajah, lebih dari satu wajah, dan wajah terlalu kecil', () => {
    expect(() => analyzeFrames([{ faces: [], width: 1000, height: 1000, ...ORTHO }], 'upload')).toThrow(FaceAnalysisError)
    expect(() => analyzeFrames([{ faces: [BASE, BASE], width: 1000, height: 1000, ...ORTHO }], 'upload')).toThrow(/lebih dari satu/)
    const small = BASE.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * 0.3, y: 0.5 + (p.y - 0.5) * 0.3, z: (p.z ?? 0) * 0.3 }))
    expect(() => analyze(small)).toThrow(/terlalu kecil/)
  })
})

// ---------------------------------------------------------------------------
// Multi-frame
// ---------------------------------------------------------------------------

describe('multi-frame (kamera)', () => {
  const jitter = (seed: number) => {
    const g = rng(seed)
    return BASE.map((p) => ({ x: p.x + g.normal() * 0.0006, y: p.y + g.normal() * 0.0006, z: p.z }))
  }

  it('15 frame stabil → median, ketidakpastian ≥ 1, jumlah frame dicatat', () => {
    const r = analyzeFrames(Array.from({ length: 15 }, (_, i) => frame(jitter(i + 1))), 'camera', TEST_CFG)
    expect(r.uncertainty).toBeGreaterThanOrEqual(1)
    expect(r.rawMetrics.frameCount).toBe(15)
    expect(r.rawMetrics.validFrames).toBe(15)
    expect(r.rawMetrics.source).toBe('camera')
    expect(r.shape.primary).toBe('oval')
  })

  it('wajah bergerak (σ R1 > 0,04) → ditolak', () => {
    const frames = Array.from({ length: 15 }, (_, i) => frame(make(vScale(i % 2 ? 1.0 : 1.12))))
    expect(() => analyzeFrames(frames, 'camera')).toThrow(/bergerak/)
  })

  it('mayoritas frame tanpa wajah → alasan terbanyak dilaporkan', () => {
    const frames = [frame(BASE), ...Array.from({ length: 14 }, () => ({ faces: [], width: 1000, height: 1000, ...ORTHO }))]
    expect(() => analyzeFrames(frames, 'camera')).toThrow(/tidak terdeteksi/)
  })
})

// ---------------------------------------------------------------------------
// 4b. Perspektif kamera (selfie dekat) — penyebab "semua orang Lonjong"
// ---------------------------------------------------------------------------

/**
 * Foto wajah (titik 0..1) dengan kamera perspektif sungguhan: jarak ke ujung hidung `distanceCm`,
 * focal length `focalPx`. z ala MediaPipe dikalikan `zScale` (skala z asli tidak pasti).
 */
function selfie(pts: Point[], distanceCm: number, focalPx = 800, zScale = 1): Point[] {
  const s = 0.4 / 15.33 // skala yang dipakai saat membuat canonicalFace.json
  const cm = pts.map((p) => ({ X: (p.x - 0.5) / s, Y: (0.5 - p.y) / s, Z: -(p.z ?? 0) / s }))
  const zNose = Math.max(...cm.map((p) => p.Z))
  return cm.map(({ X, Y, Z }) => {
    const depth = distanceCm + zNose - Z
    return { x: (500 + (focalPx * X) / depth) / 1000, y: (500 - (focalPx * Y) / depth) / 1000, z: ((-Z * focalPx) / distanceCm / 1000) * zScale }
  })
}
const shoot = (pts: Point[], d: number, f?: number, zs?: number) => analyzeFrames([{ faces: [selfie(pts, d, f, zs)], width: 1000, height: 1000 }], 'upload', TEST_CFG)

describe('4b. koreksi perspektif selfie (diperkirakan dari wajah sendiri)', () => {
  const canonicalR1 = measureFace(BASE, 1000, 1000, ORTHO, TEST_CFG).ratios.R1

  it('tanpa koreksi, selfie 30 cm membuat wajah rata-rata terbaca Lonjong (bug v2)', () => {
    const r = analyzeFrames([{ faces: [selfie(BASE, 30)], width: 1000, height: 1000, ...ORTHO }], 'upload', TEST_CFG)
    console.log(`[perspektif] tanpa koreksi: R1=${r.ratios.R1}, ${r.shape.label} ${r.shape.percentages[r.shape.primary]}%`)
    expect(r.ratios.R1).toBeGreaterThan(1.3)
    expect(r.shape.primary).toBe('oblong')
  })

  it.each([25, 35, 50])('selfie %i cm → Oval, R1 ≈ wajah asli (< 3%), jarak terperkirakan', (d) => {
    const r = shoot(BASE, d)
    console.log(`[perspektif] ${d} cm: R1=${r.ratios.R1}, ${r.shape.label} ${r.shape.percentages[r.shape.primary]}%, jarak ≈ ${r.rawMetrics.perspective.distanceCm} cm`)
    expect(Math.abs(r.ratios.R1 / canonicalR1 - 1)).toBeLessThan(0.03)
    expect(r.shape.primary).toBe('oval')
    expect(Math.abs((r.rawMetrics.perspective.distanceCm ?? 0) - d)).toBeLessThan(10)
  })

  it('tidak bergantung pada focal length maupun skala z MediaPipe (penyebab hasil Diamond di v2.1)', () => {
    for (const [f, zs] of [
      [600, 1],
      [1100, 1],
      [800, 2],
      [800, 0.5],
    ]) {
      expect(shoot(BASE, 30, f, zs).shape.primary).toBe('oval')
    }
  })

  it('bentuk wajah asli tetap terbaca setelah difoto dari dekat (tidak ikut "dikoreksi")', () => {
    const cases: Array<[Point[], FaceShape]> = [
      [make(vScale(1.15)), 'oblong'],
      [make(xBelow(Y_NOSE, (t) => 1 + 0.18 * t)), 'square'],
      [make(xAbove(Y_EYES, 1.1), xBelow(Y_NOSE, (t) => 1 - 0.14 * t)), 'heart'],
      [make(xAbove(Y_EYES, 0.9), xBelow(Y_NOSE, () => 0.9)), 'diamond'],
    ]
    for (const [pts, shape] of cases) for (const d of [25, 40]) expect(shoot(pts, d).shape.primary).toBe(shape)
  })

  it('foto tanpa perspektif → κ ≈ 0', () => {
    const m = toMetric(BASE, 1000, 1000)
    expect(estimatePerspective(m, estimatePose(m).R).kappa).toBeLessThan(0.002)
  })

  it('menyimpan garis wajah (overlay) untuk ditampilkan di atas foto', () => {
    const r = analyze(BASE)
    expect(r.rawMetrics.overlay?.contour).toHaveLength(36)
    expect(r.rawMetrics.overlay?.aspect).toBe(1)
    expect(r.rawMetrics.overlay?.points.top[1]).toBeLessThan(r.rawMetrics.overlay!.points.chin[1])
  })
})

// ---------------------------------------------------------------------------
// 5. Sebaran populasi sintetis
// ---------------------------------------------------------------------------

describe('5. sebaran populasi sintetis (5.000 wajah, seed tetap)', () => {
  it('tidak ada bentuk > 55%, tiap bentuk ≥ 3%, level B terbanyak', () => {
    const g = rng(20240611)
    const P = FACE_CONFIG.population
    const shapes: Record<string, number> = {}
    const levels: Record<string, number> = {}
    const N = 5000
    for (let i = 0; i < N; i++) {
      const ratios = {
        R1: P.R1.mu + g.normal() * P.R1.sigma,
        R2: P.R2.mu + g.normal() * P.R2.sigma,
        R3: P.R3.mu + g.normal() * P.R3.sigma,
        R4: P.R4.mu + g.normal() * P.R4.sigma,
        R5: P.R5.mu + g.normal() * P.R5.sigma,
      }
      const proportions = {} as Record<ProportionKey, number>
      for (const k of Object.keys(FACE_CONFIG.proportions) as ProportionKey[]) {
        const spec = FACE_CONFIG.proportions[k]
        const ideal = spec.ideal === 'muR1' ? P.R1.mu : spec.ideal
        const sigma = spec.sigma === 'sigmaR1' ? P.R1.sigma : spec.sigma
        proportions[k] = k === 'P6' ? ratios.R1 : ideal + g.normal() * sigma
      }
      // Asimetri populasi: log-normal di sekitar median A
      const aSymmetry = FACE_CONFIG.symmetry.aMedian.upload * Math.exp(g.normal() * 0.35)
      const core: CoreMetrics = { ratios, aSymmetry, proportions }
      const s = scoreMetrics(core)
      shapes[s.ranked[0]] = (shapes[s.ranked[0]] ?? 0) + 1
      levels[s.level] = (levels[s.level] ?? 0) + 1
    }
    const pct = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round((v / N) * 1000) / 10]))
    console.log('[populasi] bentuk %:', JSON.stringify(pct(shapes)))
    console.log('[populasi] level %:', JSON.stringify(pct(levels)))
    for (const shape of ['oval', 'round', 'square', 'heart', 'oblong', 'diamond']) {
      expect((shapes[shape] ?? 0) / N).toBeGreaterThanOrEqual(0.03)
      expect((shapes[shape] ?? 0) / N).toBeLessThanOrEqual(0.55)
    }
    const topLevel = Object.entries(levels).sort((a, b) => b[1] - a[1])[0][0]
    expect(topLevel).toBe('B')
  })
})

// ---------------------------------------------------------------------------
// 8. Config produksi pada data nyata (8 scan, export admin 16-11-2026)
// ---------------------------------------------------------------------------

describe('8. config produksi pada scan nyata', () => {
  // R1..R5, A, P1..P5, sumber — salinan dari cukurai-kalibrasi-v2.2-2026-11-16.csv
  const REAL: Array<[number, number, number, number, number, number, number, number, number, number, number, 'camera' | 'upload']> = [
    [1.0921, 0.7945, 0.7331, 0.2083, 133.2815, 0.00978, 0.9555, 0.4448, 0.9192, 1.3008, 1.2076, 'upload'],
    [1.0308, 0.8076, 0.75, 0.2144, 131.0517, 0.01249, 0.9665, 0.6006, 0.9748, 1.4428, 1.0312, 'camera'],
    [1.0853, 0.8057, 0.7703, 0.2088, 126.2176, 0.02114, 0.9049, 0.5637, 0.8146, 1.3827, 1.3176, 'upload'],
    [1.1381, 0.7566, 0.7811, 0.2171, 129.6752, 0.01384, 0.7983, 0.393, 0.881, 1.4616, 1.3893, 'upload'],
    [1.0661, 0.8242, 0.7824, 0.235, 133.2941, 0.03784, 0.8757, 0.4863, 0.8635, 1.4759, 1.0558, 'upload'],
    [1.097, 0.7927, 0.791, 0.2147, 126.6663, 0.02884, 0.8131, 0.4637, 0.8305, 1.5079, 1.2392, 'upload'],
    [1.0695, 0.824, 0.7606, 0.2205, 130.0236, 0.01895, 0.9948, 0.5857, 0.9872, 1.3676, 1.0208, 'camera'],
    [1.0457, 0.7878, 0.7658, 0.2134, 127.4496, 0.01041, 0.8765, 0.4986, 0.9458, 1.3826, 1.0465, 'camera'],
  ]
  const scored = REAL.map(([R1, R2, R3, R4, R5, A, P1, P2, P3, P4, P5, source]) =>
    scoreMetrics({ ratios: { R1, R2, R3, R4, R5 }, aSymmetry: A, proportions: { P1, P2, P3, P4, P5, P6: R1 }, source }),
  )

  it('wajah terpanjang (foto lonjong) terbaca Lonjong, bukan Oval–Diamond', () => {
    const longest = scored[3]
    expect(longest.ranked[0]).toBe('oblong')
  })

  it('skor tidak lagi sangat rendah: semua ≥ 45 dan mayoritas B ke atas', () => {
    const scores = scored.map((s) => Math.round(s.balanceScore))
    console.log('[data nyata] skor:', scores.join(', '), '| level:', scored.map((s) => s.level).join(', '))
    scores.forEach((v) => expect(v).toBeGreaterThanOrEqual(45))
    expect(scored.filter((s) => ['Sempurna', 'S', 'A', 'B'].includes(s.level)).length).toBeGreaterThanOrEqual(4)
  })

  it('bentuk kedua bervariasi (tidak semua condong ke satu bentuk)', () => {
    expect(new Set(scored.map((s) => s.ranked[1])).size).toBeGreaterThanOrEqual(3)
  })
})

// ---------------------------------------------------------------------------
// 7. Largest remainder & fungsi kecil
// ---------------------------------------------------------------------------

describe('7. normalizeToPercent (largest remainder)', () => {
  it('total selalu tepat 100', () => {
    const g = rng(7)
    for (let i = 0; i < 500; i++) {
      const v = { a: g.uniform(), b: g.uniform(), c: g.uniform(), d: g.uniform(), e: g.uniform(), f: g.uniform() }
      expect(sum(normalizeToPercent(v))).toBe(100)
    }
    expect(sum(normalizeToPercent({ a: 0, b: 0, c: 0 }))).toBe(100)
    expect(normalizeToPercent({ a: 5, b: 3, c: 2 })).toEqual({ a: 50, b: 30, c: 20 })
  })
})

describe('level & label', () => {
  it('batas level Sempurna–D', () => {
    const cases: Array<[number, number, number, LevelV2]> = [
      [96, 95, 97, 'Sempurna'],
      [96, 90, 99, 'S'], // ≥ 95 tapi simetri < 92
      [88, 80, 80, 'S'],
      [87.99, 80, 80, 'A'],
      [78, 70, 70, 'A'],
      [62, 60, 60, 'B'],
      [61.99, 60, 60, 'C'],
      [45, 40, 40, 'C'],
      [44.9, 40, 40, 'D'],
    ]
    for (const [b, s, p, expected] of cases) expect(levelFor(b, s, p)).toBe(expected)
  })

  it('keyakinan rendah → label "Kombinasi …"', () => {
    expect(shapeLabel(['oval', 'heart'], 'rendah')).toBe('Kombinasi Oval–Hati')
    expect(shapeLabel(['oval', 'heart'], 'tinggi')).toBe('Oval')
    expect(rankShapes({ oval: 40, round: 10, square: 10, heart: 30, oblong: 5, diamond: 5 }).slice(0, 2)).toEqual(['oval', 'heart'])
  })
})
