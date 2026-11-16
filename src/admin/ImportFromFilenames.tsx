import { AlertTriangle, CheckCircle2, FileUp, Loader2, Trash2, Upload, X, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../hooks/useToast'
import { FACE_SHAPE_LABEL, FACE_SHAPES, GENDER_LABEL, STYLE_PREF_LABEL, STYLE_TAGS } from '../lib/constants'
import { findExistingHairstyle, parseHairstyleFilename } from '../lib/filenameParser'
import { friendlyError, supabase } from '../lib/supabase'
import type { FaceShape, Hairstyle, HairstyleGender } from '../lib/types'
import { removeHairstyleImage, uploadHairstyleImage } from './hairstyleUpload'

interface Row {
  key: string
  file: File
  preview: string
  name: string
  description: string
  faceShapes: FaceShape[]
  gender: HairstyleGender | ''
  styleTags: string[]
  warnings: string[]
  status: 'idle' | 'saving' | 'done' | 'error'
  error?: string
}

const CONCURRENCY = 3

export default function ImportFromFilenames({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const rowsRef = useRef<Row[]>([])
  rowsRef.current = rows
  // Gaya yang sudah ada → foto dengan nama sama mengisi gaya itu (deskripsi & tag tetap terpakai)
  const [existing, setExisting] = useState<Hairstyle[]>([])
  const existingRef = useRef<Hairstyle[]>([])
  existingRef.current = existing

  const loadExisting = async () => {
    const { data } = await supabase.from('hairstyles').select('*').limit(5000)
    setExisting((data ?? []) as Hairstyle[])
    return (data ?? []) as Hairstyle[]
  }
  useEffect(() => {
    void loadExisting()
  }, [])

  const matchFor = (r: Pick<Row, 'name' | 'gender'>) => (r.gender ? findExistingHairstyle(r.name, r.gender, existingRef.current) : null)

  // Bersihkan object URL saat ditutup
  useEffect(() => () => rowsRef.current.forEach((r) => URL.revokeObjectURL(r.preview)), [])

  const addFiles = (files: FileList | null) => {
    if (!files) return
    const added: Row[] = [...files]
      .filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(f.name))
      .map((file) => {
        const p = parseHairstyleFilename(file.name)
        return {
          key: `${file.name}-${file.size}-${Math.random()}`,
          file,
          preview: URL.createObjectURL(file),
          name: p.name,
          description: '',
          faceShapes: p.faceShapes,
          gender: p.gender ?? '',
          styleTags: [],
          warnings: p.warnings,
          status: 'idle' as const,
        }
      })
    setRows((r) => [...r, ...added])
  }

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const removeRow = (key: string) =>
    setRows((rs) => {
      const r = rs.find((x) => x.key === key)
      if (r) URL.revokeObjectURL(r.preview)
      return rs.filter((x) => x.key !== key)
    })

  const isValid = (r: Row) => r.name.trim() && r.faceShapes.length > 0 && r.gender
  const pending = rows.filter((r) => r.status !== 'done')
  const invalidCount = pending.filter((r) => !isValid(r)).length

  const saveAll = async () => {
    const queue = rowsRef.current.filter((r) => r.status !== 'done' && isValid(r))
    if (queue.length === 0) return
    setSaving(true)
    // Muat ulang daftar terbaru; tandai gaya yang fotonya sudah diisi selama proses ini
    const fresh = await loadExisting()
    existingRef.current = fresh
    const filled = new Set<string>()
    let ok = 0
    let fail = 0
    const worker = async () => {
      while (queue.length) {
        const r = queue.shift()!
        update(r.key, { status: 'saving', error: undefined })
        let path: string | null = null
        try {
          const match = findExistingHairstyle(
            r.name,
            r.gender,
            existingRef.current.filter((h) => !filled.has(h.id)),
          )
          path = await uploadHairstyleImage(r.file, r.name, r.gender)
          if (match && !match.image_path) {
            // Isi foto gaya placeholder yang sudah ada
            filled.add(match.id)
            const { error } = await supabase
              .from('hairstyles')
              .update({
                image_path: path,
                face_shapes: r.faceShapes,
                description: r.description.trim() || match.description,
                style_tags: r.styleTags.length ? r.styleTags : match.style_tags,
                is_active: true,
              })
              .eq('id', match.id)
            if (error) throw error
          } else {
            // Gaya baru (atau foto tambahan untuk gaya yang sudah berfoto → salin metadatanya)
            const { error } = await supabase.from('hairstyles').insert({
              name: match?.name ?? r.name.trim(),
              description: r.description.trim() || match?.description || null,
              face_shapes: r.faceShapes,
              gender: r.gender,
              style_tags: r.styleTags.length ? r.styleTags : (match?.style_tags ?? []),
              hair_types: match?.hair_types ?? null,
              maintenance: match?.maintenance ?? 'sedang',
              image_path: path,
              is_active: true,
            })
            if (error) throw error
          }
          update(r.key, { status: 'done' })
          ok++
        } catch (err) {
          if (path) await removeHairstyleImage(path).catch(() => {})
          update(r.key, { status: 'error', error: friendlyError(err) })
          fail++
        }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker))
    setSaving(false)
    if (ok) onImported()
    toast(fail ? `${ok} berhasil, ${fail} gagal. Periksa baris bertanda merah.` : `${ok} gaya berhasil diimpor`, fail ? 'error' : 'success')
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink-900/98 backdrop-blur" role="dialog" aria-modal="true">
      <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
        <div>
          <h2 className="text-3xl text-white">Import dari Nama File</h2>
          <p className="text-xs text-ink-400">
            Pola: <code className="text-gold-300">{'{bentukwajah}_{gender}_{nomor}_{nama-gaya}.jpg'}</code> — contoh <code className="text-gold-300">oval-kotak_male_03_side-part.jpg</code>
          </p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={saving} aria-label="Tutup">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <div
          className="mb-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink-600 p-6 text-center hover:border-gold-400/60"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            addFiles(e.dataTransfer.files)
          }}
        >
          <FileUp className="h-8 w-8 text-gold-400" />
          <p className="text-sm text-ink-300">Klik atau seret banyak foto ke sini</p>
          <p className="text-xs text-ink-400">Bentuk wajah: oval, bulat/round, kotak/square, hati/heart, lonjong/oblong, diamond · Gender: male/female/unisex (atau pria/wanita)</p>
          <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => {
            addFiles(e.target.files)
            e.target.value = ''
          }} />
        </div>

        {rows.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-ink-700">
            <table className="table-base min-w-[900px]">
              <thead>
                <tr>
                  <th>Foto</th>
                  <th>Nama gaya</th>
                  <th>Bentuk wajah</th>
                  <th>Gender</th>
                  <th>Tag</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const disabled = saving || r.status === 'done'
                  return (
                    <tr key={r.key} className={r.status === 'done' ? 'opacity-60' : ''}>
                      <td>
                        <img src={r.preview} alt="" className="h-16 w-12 rounded-lg object-cover" />
                      </td>
                      <td className="min-w-[200px]">
                        <input className="input py-1.5" value={r.name} disabled={disabled} onChange={(e) => update(r.key, { name: e.target.value })} />
                        <input className="input mt-1 py-1.5 text-xs" placeholder="Deskripsi (opsional)" value={r.description} disabled={disabled} onChange={(e) => update(r.key, { description: e.target.value })} />
                        <p className="mt-1 truncate text-[11px] text-ink-400" title={r.file.name}>
                          {r.file.name}
                        </p>
                        {r.status !== 'done' &&
                          (() => {
                            const m = matchFor(r)
                            if (!m) return <p className="mt-0.5 text-[11px] text-sky-300">Gaya baru</p>
                            return (
                              <p className="mt-0.5 text-[11px] text-emerald-300">
                                {m.image_path ? `Foto tambahan untuk "${m.name}"` : `Mengisi foto "${m.name}"`}
                              </p>
                            )
                          })()}
                      </td>
                      <td className="min-w-[220px]">
                        <div className="flex flex-wrap gap-1">
                          {FACE_SHAPES.map((s) => {
                            const on = r.faceShapes.includes(s)
                            return (
                              <button
                                type="button"
                                key={s}
                                disabled={disabled}
                                onClick={() => update(r.key, { faceShapes: on ? r.faceShapes.filter((x) => x !== s) : [...r.faceShapes, s] })}
                                className={`rounded-lg border px-2 py-1 text-xs ${on ? 'border-gold-400 bg-gold-400/15 text-gold-300' : 'border-ink-600 text-ink-400'}`}
                              >
                                {FACE_SHAPE_LABEL[s]}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                      <td>
                        <select className="input py-1.5" value={r.gender} disabled={disabled} onChange={(e) => update(r.key, { gender: e.target.value as HairstyleGender })}>
                          <option value="">Pilih…</option>
                          {(['male', 'female', 'unisex'] as const).map((g) => (
                            <option key={g} value={g}>
                              {GENDER_LABEL[g]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {STYLE_TAGS.map((t) => {
                            const on = r.styleTags.includes(t)
                            return (
                              <button
                                type="button"
                                key={t}
                                disabled={disabled}
                                onClick={() => update(r.key, { styleTags: on ? r.styleTags.filter((x) => x !== t) : [...r.styleTags, t] })}
                                className={`rounded-lg border px-2 py-1 text-xs ${on ? 'border-gold-400 bg-gold-400/15 text-gold-300' : 'border-ink-600 text-ink-400'}`}
                              >
                                {STYLE_PREF_LABEL[t]}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                      <td className="min-w-[140px] text-xs">
                        {r.status === 'saving' && (
                          <span className="flex items-center gap-1 text-gold-300">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mengunggah…
                          </span>
                        )}
                        {r.status === 'done' && (
                          <span className="flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Tersimpan
                          </span>
                        )}
                        {r.status === 'error' && (
                          <span className="flex items-start gap-1 text-red-400">
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {r.error}
                          </span>
                        )}
                        {r.status === 'idle' &&
                          (isValid(r) ? (
                            <span className="text-ink-400">Siap</span>
                          ) : (
                            <span className="flex items-start gap-1 text-amber-400">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              {r.warnings[0] ?? 'Lengkapi data'}
                            </span>
                          ))}
                      </td>
                      <td>
                        {r.status !== 'done' && (
                          <button type="button" className="text-ink-400 hover:text-red-400" onClick={() => removeRow(r.key)} disabled={saving} aria-label="Hapus baris">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-ink-700 px-4 py-3">
        <span className="text-sm text-ink-400">
          {rows.length} file · {rows.filter((r) => r.status === 'done').length} tersimpan
          {invalidCount > 0 && <span className="text-amber-400"> · {invalidCount} perlu dilengkapi (dilewati)</span>}
        </span>
        <button className="btn btn-secondary ml-auto" onClick={onClose} disabled={saving}>
          Tutup
        </button>
        <button className="btn btn-primary" onClick={saveAll} disabled={saving || pending.length - invalidCount === 0}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Simpan semua ({pending.length - invalidCount})
        </button>
      </div>
    </div>
  )
}
