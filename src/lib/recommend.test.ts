import { describe, expect, it } from 'vitest'
import { matchScore, notSuitableHairstyles, prefMatch, recommendHairstyles, type RecommendProfile } from './recommend'
import type { FaceShape, Hairstyle, ShapeScores } from './types'

let n = 0
const hs = (name: string, face_shapes: FaceShape[], gender: Hairstyle['gender'], extra: Partial<Hairstyle> = {}): Hairstyle => ({
  id: `id-${++n}`,
  name,
  description: null,
  face_shapes,
  gender,
  hair_types: null,
  style_tags: [],
  maintenance: null,
  image_path: null,
  is_active: true,
  created_at: '',
  ...extra,
})

const ALL: FaceShape[] = ['oval', 'round', 'square', 'heart', 'oblong', 'diamond']
const ovalHeavy: ShapeScores = { oval: 80, heart: 8, diamond: 5, round: 3, square: 2, oblong: 2 }
const profile: RecommendProfile = { gender: 'male', hair_type: 'straight', style_preferences: ['formal'], occupation: 'Karyawan Kantor' }

describe('6. kecocokan absolut', () => {
  it('gaya tanpa bentuk wajah utama (80%) → < 60 meski rambut & preferensi cocok', () => {
    const h = hs('Tidak cocok', ['round', 'square'], 'male', { hair_types: ['straight'], style_tags: ['formal'] })
    const { match } = matchScore(h, ovalHeavy, profile)
    console.log(`[kecocokan] gaya tidak cocok = ${match}%`)
    expect(match).toBeLessThan(60)
  })

  it('gaya untuk semua bentuk + preferensi cocok → > 85', () => {
    const h = hs('Cocok', ALL, 'male', { hair_types: ['straight'], style_tags: ['formal'] })
    expect(matchScore(h, ovalHeavy, profile).match).toBeGreaterThan(85)
  })

  it('rentang tidak lagi dipaksa 86–98 dan rumusnya sesuai bobot 0.60/0.25/0.15', () => {
    const h = hs('Netral', ['oval'], 'unisex') // hair_types null → 0.7, tanpa tag
    const { match, breakdown } = matchScore(h, ovalHeavy, profile)
    expect(breakdown.face).toBeCloseTo(0.8 + 0.2 * 0.2, 5)
    expect(breakdown.hair).toBe(0.7)
    expect(match).toBe(Math.round(100 * (0.6 * breakdown.face + 0.25 * 0.7 + 0.15 * breakdown.pref)))
  })

  it('"Bebas" → M_pref = 0.7 untuk semua gaya', () => {
    const bebas = { ...profile, style_preferences: ['bebas'] }
    expect(prefMatch(hs('A', ['oval'], 'male', { style_tags: ['trendi'] }), bebas)).toBe(0.7)
    expect(prefMatch(hs('B', ['oval'], 'female'), bebas)).toBe(0.7)
  })
})

describe('recommendHairstyles', () => {
  it('hanya gender sesuai (atau unisex) dan bentuk wajah utama, terurut berdasarkan kecocokan', () => {
    const list = [
      ...Array.from({ length: 8 }, (_, i) => hs(`Oval M ${i}`, ['oval'], 'male', { style_tags: i % 2 ? ['formal'] : [] })),
      hs('Oval F', ['oval'], 'female'),
      hs('Oval U', ['oval'], 'unisex'),
      hs('Round M', ['round'], 'male'),
    ]
    const r = recommendHairstyles(list, ovalHeavy, profile)
    expect(r.length).toBeGreaterThanOrEqual(6)
    expect(r.length).toBeLessThanOrEqual(9)
    expect(r.every((x) => x.hairstyle.gender !== 'female')).toBe(true)
    expect(r.every((x) => x.hairstyle.face_shapes.includes('oval'))).toBe(true)
    for (let i = 1; i < r.length; i++) expect(r[i - 1].match).toBeGreaterThanOrEqual(r[i].match)
  })

  it('menambah dari bentuk wajah kedua bila kurang dari 6 (tanpa penalti buatan)', () => {
    const list = [hs('A', ['oval'], 'male'), hs('B', ['oval'], 'male'), ...Array.from({ length: 6 }, (_, i) => hs(`Heart ${i}`, ['heart'], 'male'))]
    const r = recommendHairstyles(list, ovalHeavy, profile)
    expect(r).toHaveLength(6)
    expect(r.filter((x) => x.viaSecondary)).toHaveLength(4)
    expect(r.filter((x) => x.viaSecondary).every((x) => x.hairstyle.face_shapes.includes('heart'))).toBe(true)
  })

  it('memprioritaskan tag formal untuk karyawan kantor & jenis rambut yang cocok', () => {
    const list = [
      hs('Kasual', ['oval'], 'male', { style_tags: ['kasual'] }),
      hs('Formal', ['oval'], 'male', { style_tags: ['formal'] }),
      hs('Ikal saja', ['oval'], 'male', { hair_types: ['curly'] }),
    ]
    const r = recommendHairstyles(list, ovalHeavy, profile)
    expect(r[0].hairstyle.name).toBe('Formal')
    expect(r[r.length - 1].hairstyle.name).toBe('Ikal saja')
  })

  it('mengabaikan gaya nonaktif dan mengembalikan [] bila galeri kosong', () => {
    expect(recommendHairstyles([], ovalHeavy, profile)).toEqual([])
    expect(recommendHairstyles([hs('X', ['oval'], 'male', { is_active: false })], ovalHeavy, profile)).toEqual([])
  })
})

describe('notSuitableHairstyles', () => {
  it('memilih gaya yang tidak memuat bentuk wajah, dengan alasan & kecocokan rendah', () => {
    const list = [hs('Cocok', ['oval'], 'male'), hs('Tidak 1', ['round'], 'male'), hs('Tidak 2', ['square', 'round'], 'male'), hs('Wanita', ['round'], 'female')]
    const r = notSuitableHairstyles(list, 'oval', 'male', [], 3, { shapeScores: ovalHeavy, profile })
    expect(r.map((x) => x.hairstyle.name).sort()).toEqual(['Tidak 1', 'Tidak 2'])
    expect(r[0].reason).toContain('Bulat')
    r.forEach((x) => expect(x.match).toBeLessThan(60))
  })
})
