/**
 * Logika rekomendasi gaya rambut (fungsi murni) — v2: kecocokan ABSOLUT.
 *
 * Kecocokan = round(100 × (0.60·M_wajah + 0.25·M_rambut + 0.15·M_pref))
 * Tidak ada lagi pemetaan min-max ke 86–98%: gaya yang memang kurang cocok
 * boleh tampil dengan nilai rendah. Bobot ada di FACE_CONFIG.matching.
 */
import { FACE_SHAPE_AVOID_REASON, FACE_SHAPE_LABEL } from './constants'
import { rankShapes } from './faceAnalysis'
import { FACE_CONFIG, FACE_SHAPE_ORDER, type FaceConfig } from './faceConfig'
import type { FaceShape, Hairstyle, Profile, ShapeScores } from './types'

export const MIN_RECOMMENDATIONS = 6
export const MAX_RECOMMENDATIONS = 9
export const NOT_SUITABLE_COUNT = 3

/** Pekerjaan → tag yang diprioritaskan (urutan: utama, kedua). */
export const OCCUPATION_TAG_PRIORITY: Record<string, string[]> = {
  'Karyawan Kantor': ['formal'],
  'Tenaga Medis': ['formal'],
  'Guru/Dosen': ['formal'],
  Wiraswasta: ['formal', 'kasual'],
  'Pekerja Kreatif': ['trendi'],
  'Pelajar/Mahasiswa': ['kasual', 'trendi'],
}

const STYLE_TAG_PREFS = ['formal', 'kasual', 'trendi']

export type RecommendProfile = Pick<Profile, 'gender' | 'hair_type' | 'style_preferences' | 'occupation'>

export interface MatchBreakdown {
  face: number
  hair: number
  pref: number
}

export interface ScoredHairstyle {
  hairstyle: Hairstyle
  /** Sama dengan `match` (dipertahankan agar kompatibel). */
  score: number
  /** Persentase kecocokan absolut 0–100. */
  match: number
  breakdown: MatchBreakdown
  /** true jika dipilih lewat bentuk wajah kedua (fallback). */
  viaSecondary: boolean
}

export interface NotSuitable {
  hairstyle: Hairstyle
  reason: string
  match: number
}

export function genderMatches(h: Hairstyle, gender: Profile['gender']): boolean {
  if (!gender) return true
  return h.gender === 'unisex' || h.gender === gender
}

/** Normalisasi nama pekerjaan "Lainnya: xxx" → "Lainnya". */
function occupationKey(occupation: string | null): string {
  if (!occupation) return ''
  return occupation.startsWith('Lainnya') ? 'Lainnya' : occupation
}

/** M_wajah = Σ (persen/100) × cocok(gaya, bentuk) */
export function faceMatch(h: Hairstyle, shapeScores: ShapeScores, cfg: FaceConfig = FACE_CONFIG): number {
  const m = cfg.matching
  const total = FACE_SHAPE_ORDER.reduce((s, shape) => s + (shapeScores[shape] ?? 0), 0) || 100
  return FACE_SHAPE_ORDER.reduce(
    (s, shape) => s + ((shapeScores[shape] ?? 0) / total) * (h.face_shapes.includes(shape) ? m.shapeMatch : m.shapeMismatch),
    0,
  )
}

/** M_rambut: 1.0 cocok · 0.7 gaya cocok semua jenis · 0.3 tidak cocok */
export function hairMatch(h: Hairstyle, profile: RecommendProfile, cfg: FaceConfig = FACE_CONFIG): number {
  const m = cfg.matching
  if (!h.hair_types || h.hair_types.length === 0) return m.hairAll
  if (!profile.hair_type) return m.hairAll
  return h.hair_types.includes(profile.hair_type) ? m.hairMatch : m.hairMismatch
}

/** M_pref = poin preferensi terpenuhi / poin maksimum ("Bebas" → 0.7 untuk semua gaya). */
export function prefMatch(h: Hairstyle, profile: RecommendProfile, cfg: FaceConfig = FACE_CONFIG): number {
  const m = cfg.matching
  const prefs = profile.style_preferences ?? []
  if (prefs.includes('bebas')) return m.prefBebas
  const tags = h.style_tags ?? []
  const priority = OCCUPATION_TAG_PRIORITY[occupationKey(profile.occupation)] ?? []
  const wanted = prefs.filter((p) => STYLE_TAG_PREFS.includes(p))

  let earned = 0
  let max = 0
  for (const p of wanted) {
    max += m.prefTag
    if (tags.includes(p)) earned += m.prefTag
  }
  if (priority[0]) {
    max += m.prefOccupationPrimary
    if (tags.includes(priority[0])) earned += m.prefOccupationPrimary
  }
  if (priority[1]) {
    max += m.prefOccupationSecondary
    if (tags.includes(priority[1])) earned += m.prefOccupationSecondary
  }
  if (profile.gender) {
    max += m.prefGenderSpecific
    if (h.gender === profile.gender) earned += m.prefGenderSpecific
  }
  return max > 0 ? earned / max : 0
}

/** Persentase kecocokan absolut 0–100 beserta rinciannya. */
export function matchScore(h: Hairstyle, shapeScores: ShapeScores, profile: RecommendProfile, cfg: FaceConfig = FACE_CONFIG): { match: number; breakdown: MatchBreakdown } {
  const m = cfg.matching
  const breakdown = { face: faceMatch(h, shapeScores, cfg), hair: hairMatch(h, profile, cfg), pref: prefMatch(h, profile, cfg) }
  const match = Math.round(100 * (m.weightFace * breakdown.face + m.weightHair * breakdown.hair + m.weightPref * breakdown.pref))
  return { match: Math.max(0, Math.min(100, match)), breakdown }
}

/**
 * Pilih 6–9 gaya untuk bentuk wajah utama; jika kurang dari 6, tambahkan dari
 * bentuk wajah berikutnya. Semua diurutkan berdasarkan Kecocokan.
 */
export function recommendHairstyles(
  hairstyles: Hairstyle[],
  shapeScores: ShapeScores,
  profile: RecommendProfile,
  opts: { min?: number; max?: number } = {},
): ScoredHairstyle[] {
  const min = opts.min ?? MIN_RECOMMENDATIONS
  const max = opts.max ?? MAX_RECOMMENDATIONS
  const ranked = rankShapes(shapeScores)
  const pool = hairstyles.filter((h) => h.is_active && genderMatches(h, profile.gender))
  const score = (h: Hairstyle, viaSecondary: boolean): ScoredHairstyle => {
    const { match, breakdown } = matchScore(h, shapeScores, profile)
    return { hairstyle: h, score: match, match, breakdown, viaSecondary }
  }
  const byMatch = (a: ScoredHairstyle, b: ScoredHairstyle) => b.match - a.match || a.hairstyle.name.localeCompare(b.hairstyle.name)

  const chosen = pool
    .filter((h) => h.face_shapes.includes(ranked[0]))
    .map((h) => score(h, false))
    .sort(byMatch)
    .slice(0, max)

  for (const shape of ranked.slice(1)) {
    if (chosen.length >= min) break
    const used = new Set(chosen.map((c) => c.hairstyle.id))
    const extra = pool
      .filter((h) => !used.has(h.id) && h.face_shapes.includes(shape))
      .map((h) => score(h, true))
      .sort(byMatch)
      .slice(0, min - chosen.length)
    chosen.push(...extra)
  }
  return chosen.sort(byMatch)
}

/**
 * Gaya "Kurang Cocok": gaya yang tidak memuat bentuk wajah utama, gender sesuai.
 * Kecocokannya ditampilkan apa adanya (biasanya rendah).
 */
export function notSuitableHairstyles(
  hairstyles: Hairstyle[],
  faceShape: FaceShape,
  gender: Profile['gender'],
  exclude: string[] = [],
  count: number = NOT_SUITABLE_COUNT,
  context?: { shapeScores: ShapeScores; profile: RecommendProfile },
): NotSuitable[] {
  const excluded = new Set(exclude)
  return hairstyles
    .filter((h) => h.is_active && !excluded.has(h.id) && genderMatches(h, gender) && !h.face_shapes.includes(faceShape))
    .map((h) => ({ h, match: context ? matchScore(h, context.shapeScores, context.profile).match : 0 }))
    .sort((a, b) => a.match - b.match || a.h.face_shapes.length - b.h.face_shapes.length || a.h.name.localeCompare(b.h.name))
    .slice(0, count)
    .map(({ h, match }) => ({
      hairstyle: h,
      match,
      reason: `${FACE_SHAPE_AVOID_REASON[faceShape]} Lebih cocok untuk wajah ${h.face_shapes.map((s) => FACE_SHAPE_LABEL[s]).join(', ')}.`,
    }))
}
