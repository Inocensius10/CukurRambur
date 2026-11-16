/**
 * Logika rekomendasi gaya rambut (fungsi murni).
 */
import { FACE_SHAPE_AVOID_REASON, FACE_SHAPE_LABEL } from './constants'
import { rankShapes } from './faceAnalysis'
import type { FaceShape, Hairstyle, Profile, ShapeScores } from './types'

export const MIN_RECOMMENDATIONS = 6
export const MAX_RECOMMENDATIONS = 9
export const NOT_SUITABLE_COUNT = 3

/** Pekerjaan → tag yang diprioritaskan. */
export const OCCUPATION_TAG_PRIORITY: Record<string, string[]> = {
  'Karyawan Kantor': ['formal'],
  'Tenaga Medis': ['formal'],
  'Guru/Dosen': ['formal'],
  Wiraswasta: ['formal', 'kasual'],
  'Pekerja Kreatif': ['trendi'],
  'Pelajar/Mahasiswa': ['kasual', 'trendi'],
}

export type RecommendProfile = Pick<Profile, 'gender' | 'hair_type' | 'style_preferences' | 'occupation'>

export interface ScoredHairstyle {
  hairstyle: Hairstyle
  score: number
  /** Persentase kecocokan yang ditampilkan di badge (85–98). */
  match: number
  /** true jika dicocokkan lewat bentuk wajah kedua (fallback). */
  viaSecondary: boolean
}

export interface NotSuitable {
  hairstyle: Hairstyle
  reason: string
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

/** Skor preferensi (di luar bentuk wajah). */
export function preferenceScore(h: Hairstyle, profile: RecommendProfile): number {
  let s = 0
  // Jenis rambut: null = cocok semua jenis
  if (!h.hair_types || h.hair_types.length === 0) s += 5
  else if (profile.hair_type && h.hair_types.includes(profile.hair_type)) s += 12
  else if (profile.hair_type) s -= 6

  // Gaya yang disukai ("bebas" = semua gaya disukai)
  const prefs = profile.style_preferences ?? []
  if (prefs.includes('bebas')) s += 4
  for (const tag of h.style_tags ?? []) if (prefs.includes(tag)) s += 7

  // Pekerjaan
  const priority = OCCUPATION_TAG_PRIORITY[occupationKey(profile.occupation)] ?? []
  priority.forEach((tag, i) => {
    if (h.style_tags?.includes(tag)) s += i === 0 ? 8 : 4
  })

  // Gaya khusus gender sedikit diprioritaskan dibanding unisex
  if (h.gender !== 'unisex') s += 2
  return s
}

/** Ubah skor mentah menjadi persentase kecocokan 85–98 (deterministik). */
export function toMatchPercent(score: number, maxScore: number, minScore: number): number {
  if (maxScore === minScore) return 96
  const t = (score - minScore) / (maxScore - minScore)
  return Math.round(86 + t * 12)
}

/**
 * Pilih 6–9 gaya teratas untuk bentuk wajah utama; jika kurang dari 6,
 * tambahkan dari bentuk wajah kedua tertinggi (lalu ketiga, dst).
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

  const scoreFor = (h: Hairstyle, shape: FaceShape) => 60 + shapeScores[shape] * 0.3 + preferenceScore(h, profile)
  const byScore = (a: { score: number; hairstyle: Hairstyle }, b: { score: number; hairstyle: Hairstyle }) =>
    b.score - a.score || a.hairstyle.name.localeCompare(b.hairstyle.name)

  const primary = ranked[0]
  const chosen: Array<Omit<ScoredHairstyle, 'match'>> = pool
    .filter((h) => h.face_shapes.includes(primary))
    .map((h) => ({ hairstyle: h, score: scoreFor(h, primary), viaSecondary: false }))
    .sort(byScore)
    .slice(0, max)

  for (const shape of ranked.slice(1)) {
    if (chosen.length >= min) break
    const used = new Set(chosen.map((c) => c.hairstyle.id))
    const extra = pool
      .filter((h) => !used.has(h.id) && h.face_shapes.includes(shape))
      // Fallback diberi penalti agar tetap di bawah gaya bentuk utama
      .map((h) => ({ hairstyle: h, score: scoreFor(h, shape) - 15, viaSecondary: true }))
      .sort(byScore)
      .slice(0, min - chosen.length)
    chosen.push(...extra)
  }

  if (chosen.length === 0) return []
  const scores = chosen.map((c) => c.score)
  const maxS = Math.max(...scores)
  const minS = Math.min(...scores)
  return chosen.map((c) => ({ ...c, match: toMatchPercent(c.score, maxS, minS) }))
}

/**
 * Gaya "Kurang Cocok": gaya yang tidak memuat bentuk wajah utama, gender sesuai.
 */
export function notSuitableHairstyles(
  hairstyles: Hairstyle[],
  faceShape: FaceShape,
  gender: Profile['gender'],
  exclude: string[] = [],
  count: number = NOT_SUITABLE_COUNT,
): NotSuitable[] {
  const excluded = new Set(exclude)
  return hairstyles
    .filter((h) => h.is_active && !excluded.has(h.id) && genderMatches(h, gender) && !h.face_shapes.includes(faceShape))
    // Prioritaskan gaya yang cocok untuk paling sedikit bentuk wajah (paling spesifik)
    .sort((a, b) => a.face_shapes.length - b.face_shapes.length || a.name.localeCompare(b.name))
    .slice(0, count)
    .map((h) => ({
      hairstyle: h,
      reason: `${FACE_SHAPE_AVOID_REASON[faceShape]} Lebih cocok untuk wajah ${h.face_shapes
        .map((s) => FACE_SHAPE_LABEL[s])
        .join(', ')}.`,
    }))
}
