/**
 * Parser nama file galeri: {bentukwajah}_{gender}_{nomor}_{nama-gaya}.jpg
 * Contoh: oval_male_01_textured-crop.jpg, oval-kotak_male_03_side-part.jpg
 * Dipakai oleh halaman admin (browser) dan scripts/seed-hairstyles.ts (Node).
 */
import type { FaceShape, HairstyleGender } from './types'

export const SHAPE_ALIASES: Record<string, FaceShape> = {
  oval: 'oval',
  bulat: 'round',
  round: 'round',
  kotak: 'square',
  persegi: 'square',
  square: 'square',
  hati: 'heart',
  heart: 'heart',
  lonjong: 'oblong',
  oblong: 'oblong',
  panjang: 'oblong',
  diamond: 'diamond',
  berlian: 'diamond',
  wajik: 'diamond',
}

export const GENDER_ALIASES: Record<string, HairstyleGender> = {
  male: 'male',
  m: 'male',
  pria: 'male',
  laki: 'male',
  'laki-laki': 'male',
  cowok: 'male',
  female: 'female',
  f: 'female',
  wanita: 'female',
  perempuan: 'female',
  cewek: 'female',
  unisex: 'unisex',
  uniseks: 'unisex',
}

export interface ParsedFilename {
  fileName: string
  faceShapes: FaceShape[]
  gender: HairstyleGender | null
  number: string | null
  name: string
  slug: string
  /** Pesan peringatan bila ada bagian yang tidak dikenali. */
  warnings: string[]
}

/** "textured-crop" → "Textured Crop" */
export function slugToTitle(slug: string): string {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

export function parseHairstyleFilename(fileName: string): ParsedFilename {
  const base = fileName.split(/[\\/]/).pop() ?? fileName
  const stem = base.replace(/\.[a-z0-9]+$/i, '')
  const parts = stem.split('_').filter((p) => p.length > 0)
  const warnings: string[] = []

  // Bagian 1: bentuk wajah (dipisah "-")
  const shapeTokens = (parts[0] ?? '').toLowerCase().split('-').filter(Boolean)
  const faceShapes: FaceShape[] = []
  for (const t of shapeTokens) {
    const s = SHAPE_ALIASES[t]
    if (s && !faceShapes.includes(s)) faceShapes.push(s)
    else if (!s) warnings.push(`Bentuk wajah "${t}" tidak dikenali`)
  }
  if (faceShapes.length === 0) warnings.push('Bentuk wajah belum diisi')

  // Bagian 2: gender
  const gender = GENDER_ALIASES[(parts[1] ?? '').toLowerCase()] ?? null
  if (!gender) warnings.push(parts[1] ? `Gender "${parts[1]}" tidak dikenali` : 'Gender belum diisi')

  // Bagian 3: nomor (opsional) & bagian 4+: nama gaya
  let number: string | null = null
  let nameParts = parts.slice(2)
  if (nameParts.length > 0 && /^\d+$/.test(nameParts[0])) {
    number = nameParts[0]
    nameParts = nameParts.slice(1)
  }
  const slugRaw = nameParts.join('-')
  const name = slugToTitle(slugRaw)
  if (!name) warnings.push('Nama gaya tidak ditemukan')

  return {
    fileName: base,
    faceShapes,
    gender,
    number,
    name: name || slugToTitle(stem),
    slug: slugify(slugRaw || stem),
    warnings,
  }
}

/** Data minimal gaya yang sudah ada di database, untuk dicocokkan dengan nama file. */
export interface ExistingHairstyleRef {
  id: string
  name: string
  gender: HairstyleGender
  image_path: string | null
}

/** Kunci pencocokan: nama di-slugify (abaikan huruf besar, tanda baca, kurung) + gender. */
export function hairstyleMatchKey(name: string, gender: string): string {
  return `${slugify(name)}|${gender}`
}

/**
 * Cari gaya yang sudah ada dengan nama & gender sama.
 * Prioritas: gaya yang belum punya foto (placeholder) agar fotonya terisi.
 */
export function findExistingHairstyle<T extends ExistingHairstyleRef>(name: string, gender: string, existing: T[]): T | null {
  const key = hairstyleMatchKey(name, gender)
  const matches = existing.filter((h) => hairstyleMatchKey(h.name, h.gender) === key)
  return matches.find((h) => !h.image_path) ?? matches[0] ?? null
}
