import { ImagePlus, Save, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { PlaceholderArt } from '../components/HairstyleImage'
import { ChoiceChips, ErrorBox, Field, Spinner } from '../components/ui'
import { useToast } from '../hooks/useToast'
import { FACE_SHAPE_LABEL, FACE_SHAPES, GENDER_LABEL, HAIR_TYPE_LABEL, HAIR_TYPES, MAINTENANCE_LABEL, MAINTENANCES, STYLE_PREF_LABEL, STYLE_TAGS } from '../lib/constants'
import { friendlyError, hairstyleImageUrl, supabase } from '../lib/supabase'
import type { FaceShape, HairType, Hairstyle, HairstyleGender, HairstyleInput, Maintenance } from '../lib/types'
import { removeHairstyleImage, uploadHairstyleImage } from './hairstyleUpload'

const EMPTY: HairstyleInput = {
  name: '',
  description: '',
  face_shapes: [],
  gender: 'male',
  hair_types: null,
  style_tags: [],
  maintenance: 'sedang',
  image_path: null,
  is_active: true,
}

export default function HairstyleFormModal({ initial, onClose, onSaved }: { initial: Hairstyle | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [v, setV] = useState<HairstyleInput>(() => (initial ? { ...EMPTY, ...initial } : EMPTY))
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const set = <K extends keyof HairstyleInput>(k: K, val: HairstyleInput[K]) => setV((s) => ({ ...s, [k]: val }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!v.name.trim()) return setError('Nama gaya wajib diisi.')
    if (v.face_shapes.length === 0) return setError('Pilih minimal satu bentuk wajah.')
    setSaving(true)
    let newPath: string | null = null
    try {
      if (file) newPath = await uploadHairstyleImage(file, v.name, v.gender)
      const payload = {
        name: v.name.trim(),
        description: v.description?.trim() || null,
        face_shapes: v.face_shapes,
        gender: v.gender,
        hair_types: v.hair_types && v.hair_types.length ? v.hair_types : null,
        style_tags: v.style_tags,
        maintenance: v.maintenance,
        is_active: v.is_active,
        image_path: newPath ?? v.image_path,
      }
      const { error } = initial ? await supabase.from('hairstyles').update(payload).eq('id', initial.id) : await supabase.from('hairstyles').insert(payload)
      if (error) throw error
      if (newPath && initial?.image_path) await removeHairstyleImage(initial.image_path)
      toast(initial ? 'Gaya diperbarui' : 'Gaya ditambahkan')
      onSaved()
    } catch (err) {
      if (newPath) await removeHairstyleImage(newPath).catch(() => {})
      setError(friendlyError(err))
      setSaving(false)
    }
  }

  const currentImage = preview ?? hairstyleImageUrl(v.image_path)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="max-h-[95dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-ink-700 bg-ink-900 p-5 sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-3xl text-white">{initial ? 'Edit Gaya' : 'Tambah Gaya'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
          <label className="group relative block aspect-[4/5] cursor-pointer overflow-hidden rounded-2xl border border-dashed border-ink-600 bg-ink-800">
            {currentImage ? <img src={currentImage} alt="" className="h-full w-full object-cover" /> : <PlaceholderArt name={v.name || 'Gaya Baru'} gender={v.gender} />}
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-black/70 py-2 text-xs text-white opacity-90 group-hover:opacity-100">
              <ImagePlus className="h-4 w-4" /> {currentImage ? 'Ganti foto' : 'Pilih foto'}
            </span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <div className="space-y-4">
            <Field label="Nama gaya" required>
              <input className="input" value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="Textured Crop" maxLength={80} />
            </Field>
            <Field label="Deskripsi (kenapa cocok)">
              <textarea className="input min-h-20" value={v.description ?? ''} onChange={(e) => set('description', e.target.value)} maxLength={400} />
            </Field>
          </div>
        </div>
        <div className="mt-5 space-y-4">
          <Field label="Bentuk wajah yang cocok" required>
            <ChoiceChips multiple columns={3} options={FACE_SHAPES.map((s) => ({ value: s, label: FACE_SHAPE_LABEL[s] }))} value={v.face_shapes} onChange={(x) => set('face_shapes', x as FaceShape[])} />
          </Field>
          <Field label="Gender">
            <ChoiceChips columns={3} options={(['male', 'female', 'unisex'] as const).map((g) => ({ value: g, label: GENDER_LABEL[g] }))} value={v.gender} onChange={(x) => set('gender', x as HairstyleGender)} />
          </Field>
          <Field label="Jenis rambut" hint="Kosongkan = cocok untuk semua jenis rambut">
            <ChoiceChips multiple columns={4} options={HAIR_TYPES.map((h) => ({ value: h, label: HAIR_TYPE_LABEL[h] }))} value={v.hair_types ?? []} onChange={(x) => set('hair_types', x as HairType[])} />
          </Field>
          <Field label="Tag gaya">
            <ChoiceChips multiple columns={3} options={STYLE_TAGS.map((t) => ({ value: t, label: STYLE_PREF_LABEL[t] }))} value={v.style_tags} onChange={(x) => set('style_tags', x as string[])} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Perawatan">
              <select className="input" value={v.maintenance ?? ''} onChange={(e) => set('maintenance', (e.target.value || null) as Maintenance | null)}>
                <option value="">—</option>
                {MAINTENANCES.map((m) => (
                  <option key={m} value={m}>
                    {MAINTENANCE_LABEL[m]}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex cursor-pointer items-center gap-3 self-end rounded-xl border border-ink-600 bg-ink-800 px-4 py-2.5 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[#e0a83e]" checked={v.is_active} onChange={(e) => set('is_active', e.target.checked)} />
              Aktif (tampil ke pengguna)
            </label>
          </div>
        </div>
        {error && <ErrorBox className="mt-4" message={error} />}
        <div className="mt-6 flex gap-3">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button className="btn btn-primary flex-1" disabled={saving}>
            {saving ? <Spinner className="h-4 w-4 text-ink-900" /> : <Save className="h-4 w-4" />} Simpan
          </button>
        </div>
      </form>
    </div>
  )
}
