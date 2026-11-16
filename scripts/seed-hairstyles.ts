/**
 * Import cepat galeri dari folder lokal ./gallery (sekali jalan).
 *
 *   npm run seed                 → import dari ./gallery
 *   npm run seed -- ./foto-lain  → import dari folder lain
 *   npm run seed -- --dry-run    → hanya tampilkan hasil parsing
 *
 * Butuh SUPABASE_SERVICE_ROLE_KEY di .env.local (JANGAN di-commit, JANGAN dipakai di frontend).
 * File yang sudah pernah diimpor (path sama) otomatis dilewati.
 */
import { createClient } from '@supabase/supabase-js'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { parseHairstyleFilename } from '../src/lib/filenameParser'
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

  let ok = 0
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
      const { data: existing, error: selErr } = await supabase.from('hairstyles').select('id').eq('image_path', storagePath).maybeSingle()
      if (selErr) throw selErr
      if (existing) {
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
      const { error: insErr } = await supabase.from('hairstyles').insert({
        name: p.name,
        face_shapes: p.faceShapes,
        gender: p.gender,
        image_path: storagePath,
        style_tags: [],
        maintenance: 'sedang',
        is_active: true,
      })
      if (insErr) throw insErr
      console.log(`✅ ${file} → ${p.name} (${p.faceShapes.join(', ')}, ${p.gender})`)
      ok++
    } catch (err) {
      console.error(`❌ ${file}: ${(err as Error).message}`)
      failed++
    }
  }
  console.log(`\nSelesai: ${ok} diimpor, ${skipped} dilewati, ${failed} gagal.`)
  if (ok > 0) console.log('Tip: hapus placeholder lewat tombol "Hapus placeholder" di /admin/hairstyles.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
