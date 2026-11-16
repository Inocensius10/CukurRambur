import type { FaceShape, Gender, HairLength, HairThickness, HairType, HairstyleGender, Level, Maintenance } from './types'

export const FACE_SHAPES: FaceShape[] = ['oval', 'round', 'square', 'heart', 'oblong', 'diamond']

export const FACE_SHAPE_LABEL: Record<FaceShape, string> = {
  oval: 'Oval',
  round: 'Bulat',
  square: 'Kotak',
  heart: 'Hati',
  oblong: 'Lonjong',
  diamond: 'Diamond',
}

export const FACE_SHAPE_COLOR: Record<FaceShape, string> = {
  oval: '#e0a83e',
  round: '#f97362',
  square: '#5aa9e6',
  heart: '#e86fb4',
  oblong: '#7bd389',
  diamond: '#a98bf5',
}

export const FACE_SHAPE_DESCRIPTION: Record<FaceShape, string> = {
  oval:
    'Wajah oval memiliki panjang sekitar 1,5 kali lebarnya dengan dahi sedikit lebih lebar dari rahang dan dagu membulat. Bentuk ini dianggap paling seimbang sehingga cocok dengan hampir semua gaya rambut.',
  round:
    'Wajah bulat memiliki panjang dan lebar yang hampir sama dengan pipi penuh dan garis rahang lembut. Gaya dengan volume di atas dan sisi yang lebih tipis membantu wajah tampak lebih panjang.',
  square:
    'Wajah kotak memiliki dahi, tulang pipi, dan rahang dengan lebar hampir sama serta garis rahang tegas. Tekstur dan lapisan membantu melembutkan sudut-sudut wajah.',
  heart:
    'Wajah hati memiliki dahi lebar yang menyempit ke dagu yang runcing. Poni dan volume di sekitar dagu membantu menyeimbangkan bagian atas dan bawah wajah.',
  oblong:
    'Wajah lonjong lebih panjang daripada lebarnya dengan sisi yang cenderung lurus. Poni dan volume di samping membantu wajah tampak lebih pendek dan seimbang.',
  diamond:
    'Wajah diamond memiliki tulang pipi paling lebar dengan dahi dan dagu yang lebih sempit. Gaya yang menambah lebar di dahi dan dagu akan menyeimbangkan tulang pipi.',
}

/** Alasan singkat kenapa gaya yang tidak memuat bentuk wajah ini kurang cocok. */
export const FACE_SHAPE_AVOID_REASON: Record<FaceShape, string> = {
  oval: 'Gaya ini cenderung menutupi proporsi wajah oval yang sudah seimbang atau menambah volume di area yang tidak perlu.',
  round: 'Gaya ini menambah lebar di sisi wajah dan kurang memberi tinggi, sehingga wajah bulat terlihat makin bulat.',
  square: 'Garis potongan yang terlalu tegas atau rata di area rahang mempertegas sudut wajah kotak.',
  heart: 'Volume di bagian atas membuat dahi tampak makin lebar dibanding dagu yang runcing.',
  oblong: 'Volume tinggi di atas atau sisi yang terlalu tipis membuat wajah lonjong terlihat makin panjang.',
  diamond: 'Sisi yang terlalu tipis menonjolkan tulang pipi dan membuat dahi serta dagu tampak lebih sempit.',
}

export const GENDER_LABEL: Record<HairstyleGender, string> = {
  male: 'Laki-laki',
  female: 'Perempuan',
  unisex: 'Unisex',
}
export const GENDERS: Gender[] = ['male', 'female']

export const OCCUPATIONS = [
  'Pelajar/Mahasiswa',
  'Karyawan Kantor',
  'Wiraswasta',
  'Pekerja Kreatif',
  'Tenaga Medis',
  'Guru/Dosen',
  'Lainnya',
] as const

export const HAIR_TYPE_LABEL: Record<HairType, string> = {
  straight: 'Lurus',
  wavy: 'Bergelombang',
  curly: 'Ikal',
  coily: 'Keriting',
}
export const HAIR_TYPES = Object.keys(HAIR_TYPE_LABEL) as HairType[]

export const HAIR_THICKNESS_LABEL: Record<HairThickness, string> = {
  thin: 'Tipis',
  medium: 'Sedang',
  thick: 'Tebal',
}
export const HAIR_THICKNESSES = Object.keys(HAIR_THICKNESS_LABEL) as HairThickness[]

export const HAIR_LENGTH_LABEL: Record<HairLength, string> = {
  short: 'Pendek',
  medium: 'Sedang',
  long: 'Panjang',
}
export const HAIR_LENGTHS = Object.keys(HAIR_LENGTH_LABEL) as HairLength[]

/** Nilai disimpan di profiles.style_preferences dan hairstyles.style_tags */
export const STYLE_PREF_LABEL: Record<string, string> = {
  formal: 'Rapi/Formal',
  kasual: 'Kasual',
  trendi: 'Trendi',
  bebas: 'Bebas',
}
export const STYLE_PREFS = Object.keys(STYLE_PREF_LABEL)
/** Tag yang dipakai di galeri (tanpa "bebas") */
export const STYLE_TAGS = ['formal', 'kasual', 'trendi']

export const MAINTENANCE_LABEL: Record<Maintenance, string> = {
  rendah: 'Perawatan rendah',
  sedang: 'Perawatan sedang',
  tinggi: 'Perawatan tinggi',
}
export const MAINTENANCES = Object.keys(MAINTENANCE_LABEL) as Maintenance[]

export const LEVELS: Level[] = ['Sempurna', 'S', 'A', 'B', 'C', 'D']

export const LEVEL_DESCRIPTION: Record<Level, string> = {
  Sempurna: 'Sangat langka — simetri dan proporsi hampir ideal di semua ukuran',
  S: 'Istimewa — keseimbangan jauh di atas kebanyakan orang',
  A: 'Sangat baik — lebih seimbang dari rata-rata',
  B: 'Baik — keseimbangan wajah umumnya berada di level ini',
  C: 'Cukup — beberapa rasio menyimpang dari ideal; gaya rambut yang tepat bisa menyeimbangkan',
  D: 'Beberapa rasio cukup jauh dari ideal (atau foto kurang ideal) — coba foto ulang dengan pencahayaan merata',
}

export const LEVEL_COLOR: Record<Level, string> = {
  Sempurna: 'from-fuchsia-300 via-amber-200 to-yellow-400 text-neutral-900',
  S: 'from-amber-300 to-yellow-500 text-neutral-900',
  A: 'from-emerald-300 to-emerald-500 text-neutral-900',
  B: 'from-sky-300 to-sky-500 text-neutral-900',
  C: 'from-neutral-300 to-neutral-500 text-neutral-900',
  D: 'from-stone-500 to-stone-700 text-white',
}

export const CONFIDENCE_LABEL: Record<'tinggi' | 'sedang' | 'rendah', string> = {
  tinggi: 'Keyakinan tinggi',
  sedang: 'Keyakinan sedang',
  rendah: 'Keyakinan rendah',
}

export const BALANCE_SCORE_LABEL = 'Skor Keseimbangan Proporsi'
export const BALANCE_SCORE_CAPTION = 'Mengukur simetri dan rasio geometris wajah, bukan tingkat ketampanan.'

export const DISCLAIMER = 'Hasil analisis bersifat simulasi dan hanya sebagai referensi gaya.'
