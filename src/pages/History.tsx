import { Camera, ChevronRight, History as HistoryIcon, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LevelBadge from '../components/LevelBadge'
import { EmptyState, ErrorBox, FullPageLoader, PageHeader } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { FACE_SHAPE_LABEL } from '../lib/constants'
import { formatDate } from '../lib/format'
import { SELFIE_BUCKET, SIGNED_URL_TTL, friendlyError, supabase } from '../lib/supabase'
import type { Analysis } from '../lib/types'

type Row = Pick<Analysis, 'id' | 'photo_path' | 'face_shape' | 'shape_scores' | 'face_score' | 'level' | 'created_at'>

export default function History() {
  const { user } = useAuth()
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    const { data, error } = await supabase
      .from('analyses')
      .select('id, photo_path, face_shape, shape_scores, face_score, level, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    if (error) {
      setError(friendlyError(error))
      setLoading(false)
      return
    }
    const list = (data ?? []) as Row[]
    setRows(list)
    const paths = list.map((r) => r.photo_path).filter((p): p is string => Boolean(p))
    if (paths.length) {
      const { data: signed } = await supabase.storage.from(SELFIE_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL)
      const map: Record<string, string> = {}
      signed?.forEach((s) => {
        if (s.path && s.signedUrl) map[s.path] = s.signedUrl
      })
      setThumbs(map)
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  const remove = async (row: Row) => {
    if (!window.confirm('Hapus hasil analisis ini beserta fotonya?')) return
    setDeletingId(row.id)
    try {
      if (row.photo_path) await supabase.storage.from(SELFIE_BUCKET).remove([row.photo_path])
      const { error } = await supabase.from('analyses').delete().eq('id', row.id)
      if (error) throw error
      setRows((r) => r.filter((x) => x.id !== row.id))
      toast('Hasil analisis dihapus')
    } catch (err) {
      toast(friendlyError(err), 'error')
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) return <FullPageLoader label="Memuat riwayat…" />

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Riwayat Analisis"
        subtitle={rows.length ? `${rows.length} hasil tersimpan` : undefined}
        action={
          <Link to="/scan" className="btn btn-primary btn-sm">
            <Camera className="h-4 w-4" /> Scan baru
          </Link>
        }
      />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && rows.length === 0 && (
        <EmptyState
          icon={HistoryIcon}
          title="Belum ada riwayat"
          description="Hasil analisis wajah Anda akan muncul di sini."
          action={
            <Link to="/scan" className="btn btn-primary">
              Mulai Analisis
            </Link>
          }
        />
      )}
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.id} className="card flex animate-fade-up items-center gap-4 p-3 sm:p-4" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
            <Link to={`/result/${r.id}`} className="h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-800">
              {r.photo_path && thumbs[r.photo_path] && <img src={thumbs[r.photo_path]} alt="" className="h-full w-full object-cover" loading="lazy" />}
            </Link>
            <Link to={`/result/${r.id}`} className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-display text-3xl leading-none text-white">{FACE_SHAPE_LABEL[r.face_shape]}</span>
                <LevelBadge level={r.level} size="sm" />
              </div>
              <p className="mt-1 text-sm text-ink-300">
                Skor <b className="text-white">{r.face_score}</b> · {r.shape_scores?.[r.face_shape]}% kemiripan
              </p>
              <p className="text-xs text-ink-400">{formatDate(r.created_at)}</p>
            </Link>
            <button className="btn btn-ghost btn-sm text-red-300" onClick={() => remove(r)} disabled={deletingId === r.id} aria-label="Hapus">
              <Trash2 className="h-4 w-4" />
            </button>
            <Link to={`/result/${r.id}`} className="hidden text-ink-400 sm:block" aria-label="Lihat">
              <ChevronRight className="h-5 w-5" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
