import { describe, expect, it } from 'vitest'
import { findExistingHairstyle, parseHairstyleFilename, slugToTitle } from './filenameParser'

describe('parseHairstyleFilename', () => {
  it('membaca pola standar', () => {
    const p = parseHairstyleFilename('oval_male_01_textured-crop.jpg')
    expect(p).toMatchObject({ faceShapes: ['oval'], gender: 'male', number: '01', name: 'Textured Crop', warnings: [] })
  })
  it('mendukung Bahasa Indonesia dan beberapa bentuk wajah', () => {
    expect(parseHairstyleFilename('kotak_female_02_long-layer.jpg')).toMatchObject({ faceShapes: ['square'], gender: 'female', name: 'Long Layer' })
    expect(parseHairstyleFilename('oval-kotak_male_03_side-part.JPG').faceShapes).toEqual(['oval', 'square'])
    expect(parseHairstyleFilename('bulat-hati-lonjong-diamond_pria_7_x.png').faceShapes).toEqual(['round', 'heart', 'oblong', 'diamond'])
  })
  it('tanpa nomor tetap terbaca dan path folder diabaikan', () => {
    expect(parseHairstyleFilename('gallery/hati_wanita_curtain-bangs.webp')).toMatchObject({ faceShapes: ['heart'], gender: 'female', number: null, name: 'Curtain Bangs', fileName: 'hati_wanita_curtain-bangs.webp' })
  })
  it('memberi peringatan untuk nama file yang tidak sesuai pola', () => {
    const p = parseHairstyleFilename('IMG_1234.jpg')
    expect(p.warnings.length).toBeGreaterThan(0)
    expect(p.faceShapes).toEqual([])
  })
})

describe('slugToTitle', () => {
  it('mengubah slug menjadi judul', () => {
    expect(slugToTitle('textured-crop')).toBe('Textured Crop')
    expect(slugToTitle('two_block--korea')).toBe('Two Block Korea')
  })
})

describe('findExistingHairstyle', () => {
  const existing = [
    { id: '1', name: 'Lob (Long Bob)', gender: 'female' as const, image_path: null },
    { id: '2', name: 'Side-Swept Bangs', gender: 'female' as const, image_path: 'female/a.jpg' },
    { id: '3', name: 'Textured Crop', gender: 'male' as const, image_path: 'male/a.jpg' },
    { id: '4', name: 'Textured Crop', gender: 'male' as const, image_path: null },
  ]
  it('cocok walau beda tanda baca/kurung', () => {
    const p = parseHairstyleFilename('oval-bulat_female_03_lob-long-bob.jpg')
    expect(findExistingHairstyle(p.name, p.gender!, existing)?.id).toBe('1')
    const q = parseHairstyleFilename('bulat_female_08_side-swept-bangs.jpg')
    expect(findExistingHairstyle(q.name, q.gender!, existing)?.id).toBe('2')
  })
  it('memprioritaskan gaya yang belum punya foto', () => {
    expect(findExistingHairstyle('Textured Crop', 'male', existing)?.id).toBe('4')
  })
  it('gender harus sama, dan null bila tidak ada', () => {
    expect(findExistingHairstyle('Textured Crop', 'female', existing)).toBeNull()
    expect(findExistingHairstyle('Gaya Baru', 'male', existing)).toBeNull()
  })
})
