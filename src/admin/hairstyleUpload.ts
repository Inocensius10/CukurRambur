import { slugify } from '../lib/filenameParser'
import { compressImage } from '../lib/image'
import { HAIRSTYLE_BUCKET, supabase } from '../lib/supabase'

/** Kompres & upload foto gaya ke bucket "hairstyles". Mengembalikan path file. */
export async function uploadHairstyleImage(file: Blob, name: string, gender: string): Promise<string> {
  const img = await compressImage(file, 1080, 0.85)
  URL.revokeObjectURL(img.url)
  const path = `${gender || 'unisex'}/${slugify(name) || 'gaya'}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`
  const { error } = await supabase.storage.from(HAIRSTYLE_BUCKET).upload(path, img.blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return path
}

export async function removeHairstyleImage(path: string | null | undefined) {
  if (!path || /^https?:\/\//.test(path)) return
  await supabase.storage.from(HAIRSTYLE_BUCKET).remove([path])
}
