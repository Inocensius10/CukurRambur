/**
 * Import cepat galeri dari folder lokal ./gallery (sekali jalan).
 *
 *   npm run seed                 → import dari ./gallery
 *   npm run seed -- ./foto-lain  → import dari folder lain
 *   npm run seed -- --dry-run    → hanya tampilkan hasil parsing
 *
 * Butuh SUPABASE_SERVICE_ROLE_KEY di .env.local (JANGAN di-commit, JANGAN dipakai di frontend).
 * File yang sudah pernah diimpor (path sama) otomatis dilewati.
 * Foto yang nama & gendernya sama dengan gaya placeholder akan MENGISI foto gaya itu
 * (deskripsi, tag, jenis rambut tetap terpakai), bukan membuat gaya baru.
 */
import { createClient } from '@supabase/supabase-js'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { findExistingHairstyle, parseHairstyleFilename, type ExistingHairstyleRef } from '../src/lib/filenameParser'
import { loadEnv, requireEnv } from './env'

loadEnv()
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const dir = resolve(args.find((a) => !a.startsWith('--')) ?? './gallery')

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

async function main() {
  let files: string[]
  try {
    files = readdirSync(dir).filter((f) => MIME[extname(f).toLowerCase()] && statSync(join(dir, f)).isFile())
  } catch {
    console.error(`❌ Folder tidak ditemukan: ${dir}`)
    process.exit(1)
  }
  if (files.length === 0) {
    console.log(`Folder ${dir} kosong. Taruh foto dengan pola {bentukwajah}_{gender}_{nomor}_{nama-gaya}.jpg`)
    return
  }
  console.log(`📁 ${files.length} file ditemukan di ${dir}${dryRun ? ' (dry run)' : ''}\n`)

  if (dryRun) {
    for (const file of files.sort()) {
      const p = parseHairstyleFilename(file)
      const valid = p.faceShapes.length > 0 && p.gender && p.name
      console.log(valid ? `• ${file} → ${p.name} | ${p.faceShapes.join(', ')} | ${p.gender}` : `⚠️  ${file}: ${p.warnings.join('; ')}`)
    }
    return
  }

  const url = requireEnv('VITE_SUPABASE_URL', 'SUPABASE_URL')
  const key = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
  const supabase = createClient(url, key, { auth: { persistSession: false } })

  type Existing = ExistingHairstyleRef & { description: string | null; style_tags: string[]; hair_types: string[] | null; maintenance: string | null }
  const { data: existingData, error: exErr } = await supabase
    .from('hairstyles')
    .select('id, name, gender, image_path, description, style_tags, hair_types, maintenance')
  if (exErr) {
    console.error(`❌ Gagal membaca tabel hairstyles: ${exErr.message}`)
    process.exit(1)
  }
  const existing = (existingData ?? []) as Existing[]

  let ok = 0
  let filledCount = 0
  let skipped = 0
  let failed = 0
  for (const file of files.sort()) {
    const p = parseHairstyleFilename(file)
    if (p.faceShapes.length === 0 || !p.gender || !p.name) {
      console.warn(`⚠️  Lewati ${file}: ${p.warnings.join('; ')}`)
      skipped++
      continue
    }
    const storagePath = `seed/${file.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')}`
    try {
      if (existing.some((h) => h.image_path === storagePath)) {
        console.log(`↷  Sudah ada: ${file}`)
        skipped++
        continue
      }
      const buffer = readFileSync(join(dir, file))
      if (buffer.length > 10 * 1024 * 1024) throw new Error('File lebih dari 10 MB, kecilkan dulu.')
      const { error: upErr } = await supabase.storage
        .from('hairstyles')
        .upload(storagePath, buffer, { contentType: MIME[extname(file).toLowerCase()], upsert: true })
      if (upErr) throw upErr
      const match = findExistingHairstyle(p.name, p.gender, existing)
      if (match && !match.image_path) {
        const { error: updErr } = await supabase
          .from('hairstyles')
          .update({ image_path: storagePath, face_shapes: p.faceShapes, is_active: true })
          .eq('id', match.id)
        if (updErr) throw updErr
        match.image_path = storagePath
        console.log(`🖼  ${file} → mengisi foto "${match.name}"`)
        filledCount++
      } else {
        const row = {
          name: match?.name ?? p.name,
          description: match?.description ?? null,
          face_shapes: p.faceShapes,
          gender: p.gender,
          image_path: storagePath,
          style_tags: match?.style_tags ?? [],
          hair_types: match?.hair_types ?? null,
          maintenance: match?.maintenance ?? 'sedang',
          is_active: true,
        }
        const { data: inserted, error: insErr } = await supabase.from('hairstyles').insert(row).select('id').single()
        if (insErr) throw insErr
        existing.push({ ...row, id: inserted.id } as Existing)
        console.log(`✅ ${file} → gaya ${match ? 'foto tambahan' : 'baru'} "${row.name}" (${p.faceShapes.join(', ')}, ${p.gender})`)
        ok++
      }
    } catch (err) {
      console.error(`❌ ${file}: ${(err as Error).message}`)
      failed++
    }
  }
  console.log(`\nSelesai: ${filledCount} mengisi placeholder, ${ok} gaya baru, ${skipped} dilewati, ${failed} gagal.`)
  if (ok + filledCount > 0) console.log('Tip: hapus placeholder lewat tombol "Hapus placeholder" di /admin/hairstyles.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
