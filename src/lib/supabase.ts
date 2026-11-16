import { createClient } from '@supabase/supabase-js'

/** Hapus spasi & tanda kutip yang sering ikut tersalin ke env variable. */
const clean = (v: string | undefined) => (v ?? '').trim().replace(/^["']|["']$/g, '').trim()

const url = clean(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, '')
const anonKey = clean(import.meta.env.VITE_SUPABASE_ANON_KEY)

function isValidUrl(v: string): boolean {
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

/** Alasan konfigurasi belum valid (null = sudah benar). Ditampilkan di layar setup. */
export const supabaseConfigProblem: string | null = !url
  ? 'VITE_SUPABASE_URL belum diisi.'
  : url.includes('xxxxxxxx')
    ? 'VITE_SUPABASE_URL masih berisi contoh dari .env.example.'
    : !isValidUrl(url)
      ? `VITE_SUPABASE_URL tidak valid: "${url}". Harus diawali https://, contoh https://abcd1234.supabase.co`
      : !anonKey
        ? 'VITE_SUPABASE_ANON_KEY belum diisi.'
        : null

/** false jika env belum diisi/valid → App menampilkan layar petunjuk setup. */
export const isSupabaseConfigured = supabaseConfigProblem === null

// Nilai dummy dipakai hanya agar createClient tidak melempar error saat .env kosong.
export const supabase = createClient(
  isSupabaseConfigured ? url : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? anonKey : 'placeholder-anon-key',
  {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  },
)

export const SELFIE_BUCKET = 'selfies'
export const HAIRSTYLE_BUCKET = 'hairstyles'
export const SIGNED_URL_TTL = 60 * 60 // 1 jam

export function hairstyleImageUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  return supabase.storage.from(HAIRSTYLE_BUCKET).getPublicUrl(path).data.publicUrl
}

export async function getSelfieSignedUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null
  const { data, error } = await supabase.storage.from(SELFIE_BUCKET).createSignedUrl(path, SIGNED_URL_TTL)
  if (error) {
    console.warn('Gagal membuat signed URL:', error.message)
    return null
  }
  return data.signedUrl
}

/** Ubah error Supabase / JS menjadi pesan Bahasa Indonesia yang ramah. */
export function friendlyError(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Terjadi kesalahan yang tidak diketahui.'
  const m = raw.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Email atau password salah.'
  if (m.includes('email not confirmed')) return 'Email belum dikonfirmasi. Cek kotak masuk email Anda.'
  if (m.includes('user already registered')) return 'Email sudah terdaftar. Silakan masuk.'
  if (m.includes('password should be at least')) return 'Password minimal 6 karakter.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('42501'))
    return 'Akses ditolak. Anda tidak memiliki izin untuk tindakan ini.'
  if (
    m.includes('algorithm_version') ||
    m.includes('raw_metrics') ||
    m.includes("'confidence' column") ||
    m.includes('analyses_level_check')
  )
    return 'Database belum diperbarui untuk rumus v2. Jalankan supabase/migrations/002_face_v2.sql di SQL Editor Supabase.'
  if (m.includes('relation') && m.includes('does not exist'))
    return 'Tabel database belum dibuat. Jalankan supabase/migrations/001_init.sql di SQL Editor.'
  if (m.includes('bucket not found')) return 'Bucket storage belum dibuat. Jalankan file migrasi SQL terlebih dahulu.'
  if (m.includes('jwt expired')) return 'Sesi berakhir. Silakan masuk kembali.'
  return raw
}
