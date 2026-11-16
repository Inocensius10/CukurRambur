import { Eye, EyeOff, FileUp, Images, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import HairstyleImage from '../components/HairstyleImage'
import { EmptyState, ErrorBox, FullPageLoader, PageHeader } from '../components/ui'
import { useToast } from '../hooks/useToast'
import { FACE_SHAPE_LABEL, FACE_SHAPES, GENDER_LABEL } from '../lib/constants'
import { friendlyError, supabase } from '../lib/supabase'
import type { Hairstyle } from '../lib/types'
import HairstyleFormModal from './HairstyleFormModal'
import { removeHairstyleImage } from './hairstyleUpload'
import ImportFromFilenames from './ImportFromFilenames'

export default function AdminHairstyles() {
  const toast = useToast()
  const [items, setItems] = useState<Hairstyle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [shape, setShape] = useState('')
  const [gender, setGender] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState<Hairstyle | null | 'new'>(null)
  const [importOpen, setImportOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase.from('hairstyles').select('*').order('created_at', { ascending: false }).limit(5000)
    if (error) setError(friendlyError(error))
    else setItems((data ?? []) as Hairstyle[])
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return items.filter(
      (h) =>
        (!term || h.name.toLowerCase().includes(term)) &&
        (!shape || h.face_shapes.includes(shape as Hairstyle['face_shapes'][number])) &&
        (!gender || h.gender === gender) &&
        (!status || (status === 'active' ? h.is_active : status === 'inactive' ? !h.is_active : !h.image_path)),
    )
  }, [items, q, shape, gender, status])

  const placeholderCount = items.filter((h) => !h.image_path).length

  const toggleActive = async (h: Hairstyle) => {
    setItems((list) => list.map((x) => (x.id === h.id ? { ...x, is_active: !x.is_active } : x)))
    const { error } = await supabase.from('hairstyles').update({ is_active: !h.is_active }).eq('id', h.id)
    if (error) {
      toast(friendlyError(error), 'error')
      void load()
    }
  }

  const remove = async (h: Hairstyle) => {
    if (!window.confirm(`Hapus gaya "${h.name}"? Foto juga akan dihapus.`)) return
    const { error } = await supabase.from('hairstyles').delete().eq('id', h.id)
    if (error) return toast(friendlyError(error), 'error')
    await removeHairstyleImage(h.image_path).catch(() => {})
    setItems((list) => list.filter((x) => x.id !== h.id))
    toast('Gaya dihapus')
  }

  const removePlaceholders = async () => {
    if (!window.confirm(`Hapus ${placeholderCount} gaya placeholder (tanpa foto)? Lakukan ini setelah galeri asli diimpor.`)) return
    const { error } = await supabase.from('hairstyles').delete().is('image_path', null)
    if (error) return toast(friendlyError(error), 'error')
    toast('Placeholder dihapus')
    void load()
  }

  if (loading) return <FullPageLoader label="Memuat galeri…" />
  if (error) return <ErrorBox message={error} onRetry={load} />

  return (
    <div>
      <PageHeader
        title="Galeri Referensi"
        subtitle={`${items.length} gaya · ${items.filter((h) => h.is_active).length} aktif${placeholderCount ? ` · ${placeholderCount} placeholder` : ''}`}
        action={
          <div className="flex flex-wrap gap-2">
            {placeholderCount > 0 && (
              <button className="btn btn-danger btn-sm" onClick={removePlaceholders}>
                <Trash2 className="h-4 w-4" /> Hapus placeholder
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={() => setImportOpen(true)}>
              <FileUp className="h-4 w-4" /> Import dari nama file
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> Tambah
            </button>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="relative col-span-2 md:col-span-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input className="input pl-9" placeholder="Cari nama gaya…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" value={shape} onChange={(e) => setShape(e.target.value)}>
          <option value="">Semua bentuk</option>
          {FACE_SHAPES.map((s) => (
            <option key={s} value={s}>
              {FACE_SHAPE_LABEL[s]}
            </option>
          ))}
        </select>
        <select className="input" value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">Semua gender</option>
          {(['male', 'female', 'unisex'] as const).map((g) => (
            <option key={g} value={g}>
              {GENDER_LABEL[g]}
            </option>
          ))}
        </select>
        <select className="input col-span-2 md:col-span-1" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
          <option value="placeholder">Placeholder (tanpa foto)</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Images}
          title={items.length ? 'Tidak ada yang cocok' : 'Galeri kosong'}
          description={items.length ? 'Ubah filter pencarian.' : 'Tambahkan gaya satu per satu atau import banyak foto sekaligus dari nama file.'}
          action={
            !items.length && (
              <button className="btn btn-primary" onClick={() => setImportOpen(true)}>
                <FileUp className="h-4 w-4" /> Import dari nama file
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {filtered.map((h) => (
            <article key={h.id} className={`overflow-hidden rounded-2xl border bg-ink-850 ${h.is_active ? 'border-ink-700' : 'border-ink-800 opacity-60'}`}>
              <div className="relative">
                <HairstyleImage hairstyle={h} className="aspect-[4/5]" />
                <span className={`badge absolute left-2 top-2 ${h.is_active ? 'bg-emerald-500/90 text-white' : 'bg-ink-600 text-ink-300'}`}>{h.is_active ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <div className="p-3">
                <h3 className="truncate text-xl leading-tight text-white" title={h.name}>
                  {h.name}
                </h3>
                <p className="text-[11px] text-ink-400">{GENDER_LABEL[h.gender]}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {h.face_shapes.map((s) => (
                    <span key={s} className="rounded bg-gold-400/10 px-1.5 py-0.5 text-[10px] text-gold-300">
                      {FACE_SHAPE_LABEL[s]}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex gap-1">
                  <button className="btn btn-secondary btn-sm flex-1" onClick={() => setEditing(h)} aria-label="Edit">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button className="btn btn-secondary btn-sm flex-1" onClick={() => toggleActive(h)} aria-label={h.is_active ? 'Nonaktifkan' : 'Aktifkan'} title={h.is_active ? 'Nonaktifkan' : 'Aktifkan'}>
                    {h.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button className="btn btn-danger btn-sm flex-1" onClick={() => remove(h)} aria-label="Hapus">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <HairstyleFormModal
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
        />
      )}
      {importOpen && <ImportFromFilenames onClose={() => setImportOpen(false)} onImported={load} />}
    </div>
  )
}
