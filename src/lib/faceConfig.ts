/**
 * Konstanta analisis wajah v2 ("Jujur & Terkalibrasi").
 *
 * SEMUA angka ajaib ada di sini agar bisa dikalibrasi ulang tanpa menyentuh logika.
 * Nilai bertanda `TODO: kalibrasi` masih sementara — jalankan `npm run calibrate`
 * dengan data hasil v2 nyata (export dari panel admin) untuk mendapat usulan nilai baru.
 */
import type { FaceShape } from './types'

// v2   : rumus jujur awal — TANPA koreksi perspektif (selfie dekat → hampir semua Lonjong).
// v2.1 : + koreksi perspektif (asumsi lensa 26 mm) — terlalu kuat di perangkat nyata (condong Diamond).
// v2.2 : perspektif diperkirakan dari wajah sendiri, simetri 2D, 15 frame digabung jadi satu wajah median.
// v2.3 : μ/σ, A_med (per sumber) & ideal proporsi dikalibrasi dari 8 scan nyata (16-11-2026).
export const ALGORITHM_VERSION = 'v2.3' as const
/** Hasil dengan versi ini memakai format raw_metrics v2 (untuk tampilan & ekspor). */
export const isV2Family = (v: string | null | undefined): boolean => typeof v === 'string' && v.startsWith('v2')
export type AlgorithmVersion = typeof ALGORITHM_VERSION

export type RatioKey = 'R1' | 'R2' | 'R3' | 'R4' | 'R5'
export type ProportionKey = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6'
export type Confidence = 'tinggi' | 'sedang' | 'rendah'
export type LevelV2 = 'Sempurna' | 'S' | 'A' | 'B' | 'C' | 'D'

export interface FaceConfig {
  /** Indeks landmark MediaPipe (diverifikasi terhadap canonical_face_model.obj). */
  landmarks: {
    top: number
    chin: number
    foreheadA: number
    foreheadB: number
    cheekA: number
    cheekB: number
    jawA: number
    jawB: number
    chinA: number
    chinB: number
    irisA: number
    irisB: number
    exocanthionA: number
    exocanthionB: number
    endocanthionA: number
    endocanthionB: number
    glabella: number
    subnasale: number
    upperLipInner: number
    lowerLipInner: number
    alareA: number
    alareB: number
    mouthA: number
    mouthB: number
    /** Titik garis tengah untuk mencari bidang tengah wajah (least squares). */
    midline: number[]
    /** Pasangan kiri-kanan untuk simetri metode cermin. */
    symmetryPairs: Array<[number, number]>
    /** Titik kaku (tidak ikut bergerak saat bicara/senyum) untuk estimasi pose. */
    poseAnchors: number[]
    /** Kontur wajah (FACE_OVAL MediaPipe) berurutan melingkar — untuk garis di halaman hasil. */
    faceOval: number[]
  }
  /**
   * Koreksi perspektif kamera. Selfie dekat membuat dahi/dagu (dekat kamera) tampak membesar
   * dan sisi wajah (jauh) mengecil → wajah tampak ±20% lebih panjang pada jarak 30 cm.
   * Kuatnya perspektif (κ) diperkirakan dari wajah itu sendiri (titik bagian dalam wajah vs
   * model kanonik 3D) — tidak bergantung pada focal length kamera maupun skala z MediaPipe.
   */
  perspective: {
    enabled: boolean
    /** Titik bagian dalam wajah (bukan titik yang diukur) untuk memperkirakan κ. */
    anchors: number[]
    /** κ maksimum (1/cm) — 1/12 ≈ jarak kamera minimal ±12 cm. */
    maxKappa: number
  }
  /** Rata-rata (μ) & simpangan baku (σ) populasi tiap rasio. */
  population: Record<RatioKey, { mu: number; sigma: number }>
  /** Aturan keanggotaan bentuk wajah berbasis ciri (z-score). */
  shapeRules: {
    sigmoidSlope: number
    lonjongZ1: number
    bulatZ1: number
    kotakZ3: number
    kotakZ1: number
    hatiZ2: number
    hatiZ3: number
    diamondZ2: number
    diamondZ3: number
    /** Lebar sebaran "Oval" di ruang z (spesifikasi: 1,0). */
    ovalSpread: number
  }
  confidence: { highGap: number; mediumGap: number }
  /** A_med per sumber: foto tunggal lebih bergoyang daripada 15 frame kamera yang digabung. */
  symmetry: { aMedian: { camera: number; upload: number }; k: number }
  proportions: Record<ProportionKey, { ideal: number | 'muR1'; sigma: number | 'sigmaR1'; label: string }>
  balance: { symmetryWeight: number; proportionWeight: number }
  levels: {
    sempurna: { score: number; symmetry: number; proportion: number }
    S: number
    A: number
    B: number
    C: number
  }
  validation: {
    minFaceWidthRatio: number
    maxYaw: number
    maxPitch: number
    maxRoll: number
    /** Di atas sudut ini (tapi di bawah batas tolak) hasil tetap diproses dengan peringatan. */
    warnAngle: number
  }
  multiFrame: {
    cameraFrames: number
    cameraDurationMs: number
    /** Frame valid minimal (proporsi dari frame yang diambil). */
    minValidFraction: number
    maxFrameStd: { R1: number }
  }
  /** Ketidakpastian default bila hanya ada satu foto (upload). */
  singleFrameUncertainty: { balance: number }
  matching: {
    weightFace: number
    weightHair: number
    weightPref: number
    shapeMatch: number
    shapeMismatch: number
    hairMatch: number
    hairAll: number
    hairMismatch: number
    prefTag: number
    prefOccupationPrimary: number
    prefOccupationSecondary: number
    prefGenderSpecific: number
    prefBebas: number
  }
  /** Tingkat sebaran level yang ditargetkan (dipakai scripts/calibrate.ts). */
  targetLevelDistribution: Record<'SPlus' | 'A' | 'B' | 'C' | 'D', number>
}

export const FACE_CONFIG: FaceConfig = {
  landmarks: {
    top: 10, // dahi atas (garis tengah)
    chin: 152, // ujung dagu (menton)
    foreheadA: 54, // dahi lateral atas
    foreheadB: 284,
    cheekA: 234, // titik terluar wajah setinggi tulang pipi
    cheekB: 454,
    jawA: 172, // rahang bawah
    jawB: 397,
    chinA: 148, // samping dagu
    chinB: 377,
    irisA: 468, // pusat iris → IOD
    irisB: 473,
    // Koreksi indeks dari spesifikasi (diverifikasi pada canonical_face_model.obj):
    // - Sudut mata 33/133 & 263/362 berada di garis kelopak, bukan ujung canthus →
    //   wajah rata-rata memberi P3 = 1,40 (seharusnya ≈1). Pakai titik mesh terluar/terdalam:
    //   exocanthion 130/359, endocanthion 243/463 → P3 = 1,05.
    exocanthionA: 130,
    exocanthionB: 359,
    endocanthionA: 243,
    endocanthionB: 463,
    // - Batas atas sepertiga tengah wajah (Farkas) adalah glabella (P9), bukan pangkal hidung
    //   P168 → wajah rata-rata P1 = 0,72 dengan 168, 0,93 dengan 9.
    glabella: 9,
    subnasale: 2, // bawah hidung
    upperLipInner: 13,
    lowerLipInner: 14,
    // - Alare = titik cuping hidung paling lateral → 129/358 (terlebar), bukan 64/294.
    alareA: 129,
    alareB: 358,
    mouthA: 61, // sudut bibir
    mouthB: 291,
    midline: [10, 151, 9, 168, 6, 197, 195, 5, 4, 1, 2, 0, 17, 152],
    symmetryPairs: [
      [33, 263], // sudut mata luar
      [133, 362], // sudut mata dalam
      [159, 386], // kelopak atas
      [145, 374], // kelopak bawah
      [70, 300], // alis luar
      [105, 334], // alis tengah
      [107, 336], // alis dalam
      [54, 284], // dahi
      [21, 251], // pelipis
      [234, 454], // tulang pipi
      [116, 345], // pipi atas
      [50, 280], // pipi tengah
      [64, 294], // cuping hidung
      [61, 291], // sudut bibir
      [58, 288], // pipi bawah
      [172, 397], // rahang
      [136, 365], // sudut rahang
      [148, 377], // samping dagu
    ],
    poseAnchors: [
      10, 151, 9, 168, 6, 197, 195, 5, 4, 1, 33, 133, 362, 263, 159, 386, 145, 374, 70, 300, 105, 334, 107, 336, 54, 284, 21,
      251, 234, 454, 127, 356, 116, 345, 50, 280, 129, 358,
    ],
    faceOval: [
      10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
      172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
    ],
  },

  // v2.1 memakai asumsi lensa 26 mm + z MediaPipe → di perangkat nyata terlalu kuat (hasil
  // condong Diamond). v2.2 memperkirakan κ langsung dari wajah. Titik acuan = hidung, sudut &
  // kelopak mata, pipi depan, dan titik dekat telinga 127/356 (paling dalam → daya ungkit
  // kedalaman ±10 cm). Alis & pelipis TIDAK dipakai karena ikut melebar pada wajah Hati.
  // Simulasi 5 bentuk × 5 kondisi kamera (jarak 25–50 cm, lensa 26–35 mm, skala z ×0,5–×2,
  // goyangan titik): 24/25 bentuk benar.
  perspective: {
    enabled: true,
    anchors: [1, 4, 5, 195, 197, 6, 168, 33, 133, 362, 263, 159, 386, 145, 374, 116, 345, 50, 280, 127, 356],
    maxKappa: 1 / 12,
  },

  // KALIBRASI v2.3 — dari 8 scan nyata (export admin 16-11-2026, 3 kamera + 5 upload).
  // Temuan: (1) wajah rata-rata nyata lebih pendek dari model kanonik MediaPipe (R1 1,078 vs 1,153;
  // kedelapan scan < 1,14) → dulu tidak ada yang terbaca Lonjong. (2) MediaPipe meredam perbedaan
  // antar-wajah: σ nyata 2–3,5× lebih kecil dari σ spesifikasi → dulu semua jatuh ke Oval.
  // σ = simpangan baku data × 1,1 (faktor aman sampel kecil). TODO: kalibrasi ulang saat data ≥ 200.
  // (μ kanonik lama: R1 1,1525 · R2 0,8193 · R3 0,7751 · R4 0,2177 · R5 132,19.)
  population: {
    R1: { mu: 1.078, sigma: 0.0365 }, // TODO: kalibrasi
    R2: { mu: 0.799, sigma: 0.0241 }, // TODO: kalibrasi
    R3: { mu: 0.767, sigma: 0.0208 }, // TODO: kalibrasi
    R4: { mu: 0.2165, sigma: 0.0094 }, // TODO: kalibrasi
    R5: { mu: 129.71, sigma: 3.06 }, // sudut rahang (derajat) — TODO: kalibrasi
  },

  shapeRules: {
    sigmoidSlope: 3,
    lonjongZ1: 1.0,
    bulatZ1: 0.75,
    kotakZ3: 0.75,
    kotakZ1: 0.25,
    hatiZ2: 0.5,
    hatiZ3: 0.5,
    diamondZ2: 0.75,
    diamondZ3: 0.25,
    // Spesifikasi = 1,0 → simulasi 20.000 wajah acak memberi Oval 57,6% (> target 55%).
    // 0,85 → Oval ±53%, bentuk lain 4–20%. TODO: kalibrasi dengan data nyata.
    ovalSpread: 0.85,
  },

  confidence: { highGap: 25, mediumGap: 10 },

  // Simetri = 100 · e^(−k·(A/A_med)²); k = ln(100/60) → wajah dengan A median mendapat 60.
  // Data nyata: median A kamera 0,0125 (15 frame digabung), upload 0,021 (foto tunggal lebih
  // bergoyang). Dengan satu A_med, foto upload selalu dihukum. TODO: kalibrasi.
  symmetry: { aMedian: { camera: 0.0125, upload: 0.021 }, k: Math.log(100 / 60) },

  // P1 & P2 memakai titik anatomis yang sudah diverifikasi dan data nyata dekat ideal → ideal kanon.
  // P3–P5: pada foto nyata titik MediaPipe terbukti bias (rata-rata P4 1,42 vs kanon 1,0; P5 1,16 vs
  // 1,5; P3 0,90 vs 1,0). Kanon estetika ketiga rasio ini ≈ rata-rata populasi, jadi idealnya
  // dinyatakan dalam "ruang landmark" = rata-rata data. σ ≈ RMS ke ideal × 1,1. TODO: kalibrasi.
  proportions: {
    P1: { ideal: 1.0, sigma: 0.12, label: 'Wajah tengah : bawah' },
    P2: { ideal: 0.5, sigma: 0.075, label: 'Bibir atas : bibir bawah + dagu' },
    P3: { ideal: 0.9, sigma: 0.07, label: 'Jarak antar mata : lebar mata' },
    P4: { ideal: 1.42, sigma: 0.075, label: 'Lebar hidung : jarak antar mata' },
    P5: { ideal: 1.16, sigma: 0.16, label: 'Lebar mulut : lebar hidung' },
    P6: { ideal: 'muR1', sigma: 'sigmaR1', label: 'Panjang : lebar wajah' },
  },

  balance: { symmetryWeight: 0.5, proportionWeight: 0.5 },

  levels: {
    sempurna: { score: 95, symmetry: 92, proportion: 92 },
    S: 88,
    A: 78,
    B: 62,
    C: 45,
  },

  validation: {
    minFaceWidthRatio: 0.18,
    maxYaw: 12,
    maxPitch: 12,
    maxRoll: 10,
    warnAngle: 6,
  },

  multiFrame: {
    cameraFrames: 15,
    cameraDurationMs: 1000,
    minValidFraction: 0.5,
    maxFrameStd: { R1: 0.04 },
  },

  singleFrameUncertainty: { balance: 5 }, // TODO: kalibrasi (bandingkan beberapa foto orang yang sama)

  matching: {
    weightFace: 0.6,
    weightHair: 0.25,
    weightPref: 0.15,
    shapeMatch: 1.0,
    shapeMismatch: 0.2,
    hairMatch: 1.0,
    hairAll: 0.7,
    hairMismatch: 0.3,
    prefTag: 1,
    prefOccupationPrimary: 1,
    prefOccupationSecondary: 0.5,
    prefGenderSpecific: 0.25,
    prefBebas: 0.7,
  },

  targetLevelDistribution: { SPlus: 0.05, A: 0.2, B: 0.45, C: 0.25, D: 0.05 },
}

export const FACE_SHAPE_ORDER: FaceShape[] = ['oval', 'round', 'square', 'heart', 'oblong', 'diamond']
