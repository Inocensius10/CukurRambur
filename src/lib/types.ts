export type FaceShape = 'oval' | 'round' | 'square' | 'heart' | 'oblong' | 'diamond'
export type Gender = 'male' | 'female'
export type HairstyleGender = Gender | 'unisex'
export type HairType = 'straight' | 'wavy' | 'curly' | 'coily'
export type HairThickness = 'thin' | 'medium' | 'thick'
export type HairLength = 'short' | 'medium' | 'long'
export type StyleTag = 'formal' | 'kasual' | 'trendi' | 'bebas'
export type Level = 'S' | 'A' | 'B' | 'C'
export type Maintenance = 'rendah' | 'sedang' | 'tinggi'

export type ShapeScores = Record<FaceShape, number>

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  age: number | null
  gender: Gender | null
  occupation: string | null
  hair_type: HairType | null
  hair_thickness: HairThickness | null
  hair_length: HairLength | null
  style_preferences: string[]
  phone: string | null
  consent: boolean
  role: 'user' | 'admin'
  onboarded: boolean
  created_at: string
  updated_at: string
}

/** Kolom yang boleh diubah user sendiri (role/email/id tidak termasuk). */
export type ProfileUpdate = Pick<
  Profile,
  | 'full_name'
  | 'age'
  | 'gender'
  | 'occupation'
  | 'hair_type'
  | 'hair_thickness'
  | 'hair_length'
  | 'style_preferences'
  | 'phone'
  | 'consent'
>

export interface Measurements {
  faceHeight: number
  foreheadWidth: number
  cheekboneWidth: number
  jawWidth: number
  chinWidth: number
  ratios: { R1: number; R2: number; R3: number; R4: number }
  thirds: { upper: number; middle: number; lower: number }
  imageWidth: number
  imageHeight: number
}

export interface Analysis {
  id: string
  user_id: string
  photo_path: string | null
  face_shape: FaceShape
  shape_scores: ShapeScores
  face_score: number
  symmetry_score: number
  proportion_score: number
  level: Level
  measurements: Measurements
  recommended_ids: string[]
  created_at: string
}

export interface Hairstyle {
  id: string
  name: string
  description: string | null
  face_shapes: FaceShape[]
  gender: HairstyleGender
  hair_types: HairType[] | null
  style_tags: string[]
  maintenance: Maintenance | null
  image_path: string | null
  is_active: boolean
  created_at: string
}

export type HairstyleInput = Omit<Hairstyle, 'id' | 'created_at'>
