import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import LevelBadge from '../components/LevelBadge'
import { EmptyState, ErrorBox, FullPageLoader } from '../components/ui'
import { FACE_SHAPE_LABEL, GENDER_LABEL, HAIR_LENGTH_LABEL, HAIR_THICKNESS_LABEL, HAIR_TYPE_LABEL, STYLE_PREF_LABEL } from '../lib/constants'
import { formatDate } from '../lib/format'
import { SELFIE_BUCKET, SIGNED_URL_TTL, friendlyError, supabase } from '../lib/supabase'
import type { Analysis, Profile } from '../lib/types'

export default function AdminUserDetail() {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [analyses, setAnalyses] = useState<Analysis[]>([])
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    const [p, a] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
      supabase.from('analyses').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    ])
    if (p.error || a.error) {
      setError(friendlyError(p.error ?? a.error))
      setLoading(false)
      return
    }
    setProfile(p.data as Profile | null)
    const list = (a.data ?? []) as Analysis[]
    setAnalyses(list)
    const paths = list.map((x) => x.photo_path).filter((x): x is string => Boolean(x))
    if (paths.length) {
      const { data } = await supabase.storage.from(SELFIE_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL)
      const map: Record<string, string> = {}
      data?.forEach((s) => s.path && s.signedUrl && (map[s.path] = s.signedUrl))
      setPhotos(map)
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <FullPageLoader />
  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!profile) return <EmptyState title="Pengguna tidak ditemukan" />

  const rows: Array<[string, string]> = [
    ['Email', profile.email ?? '—'],
    ['Umur', profile.age ? `${profile.age} tahun` : '—'],
    ['Gender', profile.gender ? GENDER_LABEL[profile.gender] : '—'],
    ['Pekerjaan', profile.occupation ?? '—'],
    ['Jenis rambut', profile.hair_type ? HAIR_TYPE_LABEL[profile.hair_type] : '—'],
    ['Ketebalan', profile.hair_thickness ? HAIR_THICKNESS_LABEL[profile.hair_thickness] : '—'],
    ['Panjang', profile.hair_length ? HAIR_LENGTH_LABEL[profile.hair_length] : '—'],
    ['Gaya disukai', (profile.style_preferences ?? []).map((s) => STYLE_PREF_LABEL[s] ?? s).join(', ') || '—'],
    ['WhatsApp', profile.phone ?? '—'],
    ['Persetujuan', profile.consent ? 'Ya' : 'Tidak'],
    ['Role', profile.role],
    ['Terdaftar', formatDate(profile.created_at)],
  ]

  return (
    <div className="space-y-6">
      <Link to="/admin/users" className="btn btn-ghost btn-sm">
        <ArrowLeft className="h-4 w-4" /> Kembali
      </Link>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <section className="card h-fit">
          <h1 className="text-4xl text-white">{profile.full_name || '(belum diisi)'}</h1>
          <dl className="mt-4 space-y-2 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-ink-800 pb-2">
                <dt className="text-ink-400">{k}</dt>
                <dd className="text-right text-white">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className="mb-3 text-3xl text-white">Riwayat Analisis ({analyses.length})</h2>
          {analyses.length === 0 ? (
            <EmptyState title="Belum ada analisis" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {analyses.map((a) => (
                <article key={a.id} className="card flex gap-4 p-3">
                  <div className="h-32 w-24 shrink-0 overflow-hidden rounded-xl bg-ink-800">
                    {a.photo_path && photos[a.photo_path] ? (
                      <a href={photos[a.photo_path]} target="_blank" rel="noreferrer">
                        <img src={photos[a.photo_path]} alt="Selfie" className="h-full w-full object-cover" />
                      </a>
                    ) : (
                      <div className="grid h-full place-items-center text-[10px] text-ink-400">Tanpa foto</div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-3xl leading-none text-white">{FACE_SHAPE_LABEL[a.face_shape]}</span>
                      <LevelBadge level={a.level} size="sm" />
                    </div>
                    <p className="mt-1 text-ink-300">
                      Skor {a.face_score} · Simetri {a.symmetry_score} · Proporsi {a.proportion_score}
                    </p>
                    <p className="mt-1 text-xs text-ink-400">
                      {Object.entries(a.shape_scores ?? {})
                        .sort((x, y) => (y[1] as number) - (x[1] as number))
                        .slice(0, 3)
                        .map(([k, v]) => `${FACE_SHAPE_LABEL[k as keyof typeof FACE_SHAPE_LABEL] ?? k} ${v}%`)
                        .join(' · ')}
                    </p>
                    <p className="mt-1 text-xs text-ink-400">{formatDate(a.created_at)}</p>
                    <Link to={`/result/${a.id}`} className="mt-2 inline-flex items-center gap-1 text-xs text-gold-400 hover:underline">
                      Lihat hasil lengkap <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
