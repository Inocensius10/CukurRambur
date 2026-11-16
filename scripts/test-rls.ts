/**
 * Uji Row Level Security: memastikan user A dan user B tidak bisa saling membaca data/foto.
 *
 *   npm run test:rls
 *
 * Butuh VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (.env) dan SUPABASE_SERVICE_ROLE_KEY (.env.local).
 * Script membuat 2 user uji sementara (email terkonfirmasi) lalu menghapusnya kembali.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { loadEnv, requireEnv } from './env'

loadEnv()
const url = requireEnv('VITE_SUPABASE_URL', 'SUPABASE_URL')
const anon = requireEnv('VITE_SUPABASE_ANON_KEY')
const service = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
const admin = createClient(url, service, { auth: { persistSession: false } })

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail = '') {
  if (ok) passed++
  else failed++
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

async function makeUser(tag: string): Promise<{ id: string; client: SupabaseClient }> {
  const email = `rls-test-${tag}-${Date.now()}@example.com`
  const password = `Test-${Math.random().toString(36).slice(2)}A1!`
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error || !data.user) throw error ?? new Error('createUser gagal')
  const client = createClient(url, anon, { auth: { persistSession: false } })
  const { error: signErr } = await client.auth.signInWithPassword({ email, password })
  if (signErr) throw signErr
  return { id: data.user.id, client }
}

async function main() {
  console.log('Membuat 2 user uji…\n')
  const A = await makeUser('a')
  const B = await makeUser('b')
  const photoPath = `${A.id}/rls-test.jpg`
  try {
    // Data milik A
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
    const up = await A.client.storage.from('selfies').upload(photoPath, jpeg, { contentType: 'image/jpeg' })
    check('A bisa upload selfie ke foldernya sendiri', !up.error, up.error?.message)
    const ins = await A.client
      .from('analyses')
      .insert({ user_id: A.id, photo_path: photoPath, face_shape: 'oval', shape_scores: { oval: 100 }, face_score: 90, symmetry_score: 90, proportion_score: 90, level: 'S' })
      .select('id')
      .single()
    check('A bisa menyimpan analisis', !ins.error, ins.error?.message)
    const analysisId = ins.data?.id

    // B mencoba mengakses data A
    const bSelect = await B.client.from('analyses').select('id').eq('id', analysisId ?? '')
    check('B TIDAK bisa membaca analisis A', !bSelect.error && (bSelect.data?.length ?? 0) === 0)
    const bProfile = await B.client.from('profiles').select('id').eq('id', A.id)
    check('B TIDAK bisa membaca profil A', (bProfile.data?.length ?? 0) === 0)
    const bDownload = await B.client.storage.from('selfies').download(photoPath)
    check('B TIDAK bisa mengunduh foto A', Boolean(bDownload.error))
    const bSigned = await B.client.storage.from('selfies').createSignedUrl(photoPath, 60)
    check('B TIDAK bisa membuat signed URL foto A', Boolean(bSigned.error))
    const bUpload = await B.client.storage.from('selfies').upload(`${A.id}/evil.jpg`, jpeg, { contentType: 'image/jpeg' })
    check('B TIDAK bisa upload ke folder A', Boolean(bUpload.error))
    const bDelete = await B.client.from('analyses').delete().eq('id', analysisId ?? '').select('id')
    check('B TIDAK bisa menghapus analisis A', (bDelete.data?.length ?? 0) === 0)
    const bInsertForA = await B.client.from('analyses').insert({ user_id: A.id, face_shape: 'oval', level: 'C' })
    check('B TIDAK bisa membuat analisis atas nama A', Boolean(bInsertForA.error))

    // Eskalasi hak akses
    const role = await B.client.from('profiles').update({ role: 'admin' }).eq('id', B.id)
    const { data: bRow } = await admin.from('profiles').select('role').eq('id', B.id).single()
    check('B TIDAK bisa mengubah role sendiri menjadi admin', Boolean(role.error) && bRow?.role === 'user')
    const hs = await B.client.from('hairstyles').insert({ name: 'hack', face_shapes: ['oval'], gender: 'male' })
    check('User biasa TIDAK bisa menambah hairstyle', Boolean(hs.error))
    const hsUp = await B.client.storage.from('hairstyles').upload('hack.jpg', jpeg, { contentType: 'image/jpeg' })
    check('User biasa TIDAK bisa upload ke bucket hairstyles', Boolean(hsUp.error))

    // A tetap bisa membaca miliknya
    const aSelect = await A.client.from('analyses').select('id').eq('id', analysisId ?? '')
    check('A bisa membaca analisisnya sendiri', (aSelect.data?.length ?? 0) === 1)
  } finally {
    await admin.storage.from('selfies').remove([photoPath, `${A.id}/evil.jpg`])
    await admin.auth.admin.deleteUser(A.id)
    await admin.auth.admin.deleteUser(B.id)
    console.log('\nUser uji dihapus.')
  }
  console.log(`\nHasil: ${passed} lulus, ${failed} gagal.`)
  process.exit(failed ? 1 : 0)
}

main().catch((e) => {
  console.error('❌ Error:', e.message ?? e)
  process.exit(1)
})
