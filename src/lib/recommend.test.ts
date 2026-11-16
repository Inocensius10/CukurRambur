import { describe, expect, it } from 'vitest'
import { notSuitableHairstyles, recommendHairstyles, type RecommendProfile } from './recommend'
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

const scores: ShapeScores = { oval: 60, heart: 20, diamond: 10, round: 4, square: 3, oblong: 3 }
const profile: RecommendProfile = { gender: 'male', hair_type: 'straight', style_preferences: ['formal'], occupation: 'Karyawan Kantor' }

describe('recommendHairstyles', () => {
  it('hanya memilih gender yang sesuai (atau unisex) dan bentuk wajah utama', () => {
    const list = [
      ...Array.from({ length: 8 }, (_, i) => hs(`Oval M ${i}`, ['oval'], 'male')),
      hs('Oval F', ['oval'], 'female'),
      hs('Oval U', ['oval'], 'unisex'),
      hs('Round M', ['round'], 'male'),
    ]
    const r = recommendHairstyles(list, scores, profile)
    expect(r.length).toBeGreaterThanOrEqual(6)
    expect(r.length).toBeLessThanOrEqual(9)
    expect(r.every((x) => x.hairstyle.gender !== 'female')).toBe(true)
    expect(r.every((x) => x.hairstyle.face_shapes.includes('oval'))).toBe(true)
  })

  it('menambah dari bentuk wajah kedua bila kurang dari 6', () => {
    const list = [
      hs('A', ['oval'], 'male'),
      hs('B', ['oval'], 'male'),
      ...Array.from({ length: 6 }, (_, i) => hs(`Heart ${i}`, ['heart'], 'male')),
    ]
    const r = recommendHairstyles(list, scores, profile)
    expect(r).toHaveLength(6)
    expect(r.slice(0, 2).every((x) => !x.viaSecondary)).toBe(true)
    expect(r.slice(2).every((x) => x.viaSecondary && x.hairstyle.face_shapes.includes('heart'))).toBe(true)
  })

  it('memprioritaskan tag formal untuk karyawan kantor & jenis rambut yang cocok', () => {
    const list = [
      hs('Kasual', ['oval'], 'male', { style_tags: ['kasual'] }),
      hs('Formal', ['oval'], 'male', { style_tags: ['formal'] }),
      hs('Ikal saja', ['oval'], 'male', { hair_types: ['curly'] }),
    ]
    const r = recommendHairstyles(list, scores, profile)
    expect(r[0].hairstyle.name).toBe('Formal')
    expect(r[r.length - 1].hairstyle.name).toBe('Ikal saja')
    r.forEach((x) => {
      expect(x.match).toBeGreaterThanOrEqual(85)
      expect(x.match).toBeLessThanOrEqual(98)
    })
  })

  it('mengabaikan gaya nonaktif dan mengembalikan [] bila galeri kosong', () => {
    expect(recommendHairstyles([], scores, profile)).toEqual([])
    expect(recommendHairstyles([hs('X', ['oval'], 'male', { is_active: false })], scores, profile)).toEqual([])
  })
})

describe('notSuitableHairstyles', () => {
  it('memilih gaya yang tidak memuat bentuk wajah dengan alasan', () => {
    const list = [hs('Cocok', ['oval'], 'male'), hs('Tidak 1', ['round'], 'male'), hs('Tidak 2', ['square', 'round'], 'male'), hs('Wanita', ['round'], 'female')]
    const r = notSuitableHairstyles(list, 'oval', 'male')
    expect(r.map((x) => x.hairstyle.name)).toEqual(['Tidak 1', 'Tidak 2'])
    expect(r[0].reason).toContain('Bulat')
  })
})
