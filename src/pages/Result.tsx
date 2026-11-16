import { toPng } from 'html-to-image'
import { AlertTriangle, Camera, Download, Eye, EyeOff, Info, Ruler, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import CompareModal from '../components/CompareModal'
import FaceShapeOverlay, { FaceShapeLegend } from '../components/FaceShapeOverlay'
import HairstyleCard from '../components/HairstyleCard'
import LevelBadge from '../components/LevelBadge'
import ScoreGauge from '../components/ScoreGauge'
import ShapeDonut from '../components/ShapeDonut'
import { EmptyState, ErrorBox, FullPageLoader, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useFavorites } from '../hooks/useFavorites'
import { useToast } from '../hooks/useToast'
import {
  BALANCE_SCORE_CAPTION,
  BALANCE_SCORE_LABEL,
  CONFIDENCE_LABEL,
  DISCLAIMER,
  FACE_SHAPE_DESCRIPTION,
  FACE_SHAPE_LABEL,
  LEVEL_DESCRIPTION,
} from '../lib/constants'
import { rankShapes } from '../lib/faceAnalysis'
import { formatDate } from '../lib/format'
import { downloadDataUrl } from '../lib/image'
import { FACE_CONFIG, isV2Family, type ProportionKey } from '../lib/faceConfig'
import { matchScore, notSuitableHairstyles, type ScoredHairstyle } from '../lib/recommend'
import { SELFIE_BUCKET, friendlyError, getSelfieSignedUrl, supabase } from '../lib/supabase'
import type { Analysis, Hairstyle, Profile } from '../lib/types'

export default function Result() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const fresh = Boolean((location.state as { fresh?: boolean } | null)?.fresh)
  const { profile } = useAuth()
  const toast = useToast()
  const favorites = useFavorites()

  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [hairstyles, setHairstyles] = useState<Hairstyle[]>([])
  const [selfieUrl, setSelfieUrl] = useState<string | null>(null)
  const [ownerProfile, setOwnerProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revealCount, setRevealCount] = useState(0)
  const [compareIndex, setCompareIndex] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showLines, setShowLines] = useState(true)
  const exportRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase.from('analyses').select('*').eq('id', id).maybeSingle()
      if (error) throw error
      if (!data) {
        setAnalysis(null)
        return
      }
      const a = data as Analysis
      setAnalysis(a)
      // Admin melihat hasil user lain → pakai profil pemilik untuk rekomendasi
      if (profile && a.user_id !== profile.id) {
        const { data: owner } = await supabase.from('profiles').select('*').eq('id', a.user_id).maybeSingle()
        setOwnerProfile((owner as Profile | null) ?? null)
      } else setOwnerProfile(null)
      const ids = a.recommended_ids ?? []
      const [active, recommended] = await Promise.all([
        supabase.from('hairstyles').select('*').eq('is_active', true),
        ids.length ? supabase.from('hairstyles').select('*').in('id', ids) : Promise.resolve({ data: [], error: null }),
      ])
      if (active.error) throw active.error
      if (recommended.error) throw recommended.error
      const map = new Map<string, Hairstyle>()
      ;[...(active.data ?? []), ...(recommended.data ?? [])].forEach((h) => map.set(h.id, h as Hairstyle))
      setHairstyles([...map.values()])

      // Selfie → blob URL (agar bisa diekspor ke PNG tanpa masalah CORS)
      const signed = await getSelfieSignedUrl(a.photo_path)
      if (signed) {
        try {
          const blob = await fetch(signed).then((r) => {
            if (!r.ok) throw new Error()
            return r.blob()
          })
          setSelfieUrl(URL.createObjectURL(blob))
        } catch {
          setSelfieUrl(signed)
        }
      }
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, profile?.id])

  useEffect(() => {
    void load()
  }, [load])

  const subject = ownerProfile ?? profile

  useEffect(
    () => () => {
      if (selfieUrl?.startsWith('blob:')) URL.revokeObjectURL(selfieUrl)
    },
    [selfieUrl],
  )

  // Rekomendasi yang disimpan + persentase kecocokan
  const recommendations: ScoredHairstyle[] = useMemo(() => {
    if (!analysis || !subject) return []
    const byId = new Map(hairstyles.map((h) => [h.id, h]))
    // Kecocokan absolut dihitung ulang dari persentase bentuk wajah & profil saat ini
    return (analysis.recommended_ids ?? [])
      .map((rid): ScoredHairstyle | null => {
        const h = byId.get(rid)
        if (!h) return null
        const { match, breakdown } = matchScore(h, analysis.shape_scores, subject)
        return { hairstyle: h, score: match, match, breakdown, viaSecondary: !h.face_shapes.includes(analysis.face_shape) }
      })
      .filter((x): x is ScoredHairstyle => x !== null)
      .sort((a, b) => b.match - a.match)
  }, [analysis, hairstyles, subject])

  const notSuitable = useMemo(() => {
    if (!analysis) return []
    return notSuitableHairstyles(hairstyles, analysis.face_shape, subject?.gender ?? null, analysis.recommended_ids, 3, subject ? { shapeScores: analysis.shape_scores, profile: subject } : undefined)
  }, [analysis, hairstyles, subject])

  // Kartu muncul satu per satu
  useEffect(() => {
    if (loading || recommendations.length === 0) return
    setRevealCount(0)
    const interval = fresh ? 650 : 120
    let n = 0
    const t = setInterval(() => {
      n += 1
      setRevealCount(n)
      if (n >= recommendations.length) clearInterval(t)
    }, interval)
    return () => clearInterval(t)
  }, [loading, recommendations.length, fresh])

  const exportPng = async () => {
    if (!exportRef.current) return
    setExporting(true)
    try {
      const dataUrl = await toPng(exportRef.current, {
        pixelRatio: 2,
        backgroundColor: '#141414',
        cacheBust: true,
        // Tombol & elemen interaktif tidak ikut dicetak
        filter: (node) => !(node instanceof HTMLElement && node.dataset.exportIgnore === 'true'),
      })
      downloadDataUrl(dataUrl, `cukurai-hasil-${analysis?.created_at.slice(0, 10) ?? 'analisis'}.png`)
      toast('Hasil berhasil diunduh')
    } catch (err) {
      console.error(err)
      toast('Gagal mengekspor gambar. Coba lagi atau gunakan screenshot.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const remove = async () => {
    if (!analysis) return
    if (!window.confirm('Hapus hasil analisis ini beserta fotonya?')) return
    setDeleting(true)
    try {
      if (analysis.photo_path) await supabase.storage.from(SELFIE_BUCKET).remove([analysis.photo_path])
      const { error } = await supabase.from('analyses').delete().eq('id', analysis.id)
      if (error) throw error
      toast('Hasil analisis dihapus')
      navigate('/history', { replace: true })
    } catch (err) {
      toast(friendlyError(err), 'error')
      setDeleting(false)
    }
  }

  if (loading) return <FullPageLoader label="Memuat hasil analisis…" />
  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!analysis) {
    return (
      <EmptyState
        title="Hasil tidak ditemukan"
        description="Hasil analisis ini tidak ada atau sudah dihapus."
        action={
          <Link to="/scan" className="btn btn-primary">
            Scan baru
          </Link>
        }
      />
    )
  }

  const ranked = rankShapes(analysis.shape_scores)
  const m = analysis.measurements
  const isOwner = analysis.user_id === profile?.id
  // v2 menyimpan raw_metrics; hasil lama (v1) tidak punya label kombinasi/keyakinan/ketidakpastian
  const raw = isV2Family(analysis.algorithm_version) ? analysis.raw_metrics : null
  // Versi rumus lama yang diketahui bias: v2 (tanpa koreksi perspektif → condong Lonjong),
  // v2.1 (koreksi perspektif terlalu kuat → condong Diamond, simetri terlalu ketat),
  // v2.2 (belum dikalibrasi data nyata → condong Oval)
  const outdatedNote =
    analysis.algorithm_version === 'v2'
      ? 'Hasil ini dari rumus v2 awal yang belum mengoreksi perspektif kamera, sehingga bentuk wajah cenderung terbaca Lonjong. Scan ulang untuk hasil yang lebih akurat.'
      : analysis.algorithm_version === 'v2.1'
        ? 'Hasil ini dari rumus v2.1 yang koreksi perspektifnya terlalu kuat (bentuk cenderung Diamond) dan penilaian simetrinya terlalu ketat. Scan ulang untuk hasil yang lebih akurat.'
        : analysis.algorithm_version === 'v2.2'
          ? 'Hasil ini dihitung sebelum kalibrasi dengan data nyata (v2.2), sehingga bentuk wajah cenderung Oval. Scan ulang untuk hasil yang lebih akurat.'
          : null
  const confidence = analysis.confidence ?? raw?.confidence ?? null
  const label = raw?.shapeLabel ?? FACE_SHAPE_LABEL[analysis.face_shape]

  return (
    <div className="space-y-8">
      {/* ====== Kartu ringkasan (diekspor ke PNG) ====== */}
      <div ref={exportRef} className="rounded-3xl border border-ink-700 bg-ink-900 p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <span className="font-display text-xl tracking-wider text-white">
            Cukur<span className="text-gold-400">AI</span> · Hasil Analisis
          </span>
          <span className="text-xs text-ink-400">
            {!isOwner && ownerProfile ? `${ownerProfile.full_name ?? ownerProfile.email} · ` : ''}
            {formatDate(analysis.created_at)}
          </span>
        </div>
        <div className="grid gap-5 md:grid-cols-[260px_1fr]">
          <div className="mx-auto w-full max-w-[260px] space-y-2">
            {raw?.overlay && m?.ratios ? (
              <>
                <FaceShapeOverlay imageUrl={selfieUrl} overlay={raw.overlay} shape={analysis.face_shape} ratios={m.ratios} showLines={showLines} />
                <button type="button" data-export-ignore="true" className="btn btn-ghost btn-sm w-full" onClick={() => setShowLines((v) => !v)}>
                  {showLines ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showLines ? 'Sembunyikan garis wajah' : 'Tampilkan garis wajah'}
                </button>
                {showLines && <FaceShapeLegend shape={analysis.face_shape} />}
              </>
            ) : (
              <>
                <div className="aspect-[4/5] overflow-hidden rounded-2xl border border-gold-400/30 bg-ink-800">
                  {selfieUrl ? <img src={selfieUrl} alt="Foto Anda" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-xs text-ink-400">Foto tidak tersedia</div>}
                </div>
                <p className="text-center text-[11px] text-ink-400">Garis bentuk wajah tersedia untuk hasil scan baru.</p>
              </>
            )}
          </div>
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex-1">
                <p className="text-xs uppercase tracking-widest text-ink-400">Tipe Wajah</p>
                <h1 className={`text-gradient-gold leading-none ${label.length > 12 ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-7xl'}`}>{label}</h1>
                <p className="mt-1 text-sm text-ink-300">
                  {FACE_SHAPE_LABEL[analysis.face_shape]} {analysis.shape_scores[analysis.face_shape]}% · kedua: {FACE_SHAPE_LABEL[ranked[1]]} {analysis.shape_scores[ranked[1]]}%
                </p>
                {confidence && (
                  <span
                    className={`badge mt-2 ${confidence === 'tinggi' ? 'bg-emerald-500/15 text-emerald-300' : confidence === 'sedang' ? 'bg-amber-500/15 text-amber-300' : 'bg-ink-700 text-ink-300'}`}
                  >
                    <ShieldCheck className="h-3 w-3" /> {CONFIDENCE_LABEL[confidence]}
                  </span>
                )}
              </div>
              <LevelBadge level={analysis.level} />
            </div>
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              <div className="rounded-2xl bg-ink-850 p-3">
                <ScoreGauge score={analysis.face_score} label={BALANCE_SCORE_LABEL} uncertainty={raw?.uncertainty} caption={BALANCE_SCORE_CAPTION} />
                <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-ink-800 p-2">
                    <div className="font-display text-2xl text-white">{analysis.symmetry_score}</div>
                    <div className="text-ink-400">Simetri</div>
                  </div>
                  <div className="rounded-lg bg-ink-800 p-2">
                    <div className="font-display text-2xl text-white">{analysis.proportion_score}</div>
                    <div className="text-ink-400">Proporsi</div>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl bg-ink-850 p-4">
                <p className="mb-3 text-xs uppercase tracking-widest text-ink-400">Persentase Bentuk Wajah</p>
                <ShapeDonut scores={analysis.shape_scores} animate={!exporting} />
              </div>
            </div>
            <p className="text-sm text-ink-300">
              <b className="text-white">Level {analysis.level}:</b> {LEVEL_DESCRIPTION[analysis.level]}
            </p>
            {raw?.warnings?.map((w) => (
              <p key={w} className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" /> {w}
              </p>
            ))}
            {outdatedNote && (
              <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {outdatedNote}
              </p>
            )}
            {!raw && <p className="text-xs text-ink-400">Hasil ini dihitung dengan rumus versi lama (v1). Scan ulang untuk hasil dengan rumus terbaru.</p>}
          </div>
        </div>
        <p className="mt-4 text-center text-[11px] text-ink-400">{DISCLAIMER}</p>
      </div>

      {/* ====== Aksi ====== */}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" onClick={exportPng} disabled={exporting}>
          {exporting ? <Spinner className="h-4 w-4 text-ink-900" /> : <Download className="h-4 w-4" />} Unduh Hasil
        </button>
        <Link to="/scan" className="btn btn-secondary">
          <Camera className="h-4 w-4" /> Scan Ulang
        </Link>
        {isOwner && (
          <button className="btn btn-danger ml-auto" onClick={remove} disabled={deleting}>
            <Trash2 className="h-4 w-4" /> Hapus
          </button>
        )}
      </div>

      {/* ====== Penjelasan ====== */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 flex items-center gap-2 text-3xl text-white">
            <Info className="h-5 w-5 text-gold-400" /> Tentang Wajah {FACE_SHAPE_LABEL[analysis.face_shape]}
          </h2>
          <p className="text-sm leading-relaxed text-ink-300">{FACE_SHAPE_DESCRIPTION[analysis.face_shape]}</p>
        </section>
        {m?.ratios && (
          <section className="card">
            <h2 className="mb-3 flex items-center gap-2 text-3xl text-white">
              <Ruler className="h-5 w-5 text-gold-400" /> Pengukuran
            </h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-ink-400">Panjang : lebar wajah</dt>
              <dd className="text-right tabular-nums text-white">{m.ratios.R1.toFixed(2)}</dd>
              <dt className="text-ink-400">Dahi : tulang pipi</dt>
              <dd className="text-right tabular-nums text-white">{m.ratios.R2.toFixed(2)}</dd>
              <dt className="text-ink-400">Rahang : tulang pipi</dt>
              <dd className="text-right tabular-nums text-white">{m.ratios.R3.toFixed(2)}</dd>
              <dt className="text-ink-400">Dagu : rahang</dt>
              <dd className="text-right tabular-nums text-white">{m.ratios.R4.toFixed(2)}</dd>
              {m.ratios.R5 !== undefined && (
                <>
                  <dt className="text-ink-400">Sudut rahang</dt>
                  <dd className="text-right tabular-nums text-white">{m.ratios.R5.toFixed(0)}°</dd>
                </>
              )}
            </dl>
            {raw && (
              <>
                <h3 className="mb-2 mt-5 text-xl text-white">Rincian Skor Proporsi</h3>
                <ul className="space-y-1.5 text-sm">
                  {(Object.keys(FACE_CONFIG.proportions) as ProportionKey[]).map((k) => {
                    const score = raw.proportionScores?.[k]
                    if (score === undefined) return null
                    return (
                      <li key={k} className="flex items-center gap-3">
                        <span className="flex-1 text-ink-400">{FACE_CONFIG.proportions[k].label}</span>
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink-700">
                          <div className="h-full rounded-full bg-gold-400" style={{ width: `${Math.round(score)}%` }} />
                        </div>
                        <span className="w-8 text-right tabular-nums text-white">{Math.round(score)}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-3 text-xs text-ink-400">
                  Simetri {analysis.symmetry_score} · {raw.validFrames > 1 ? `median dari ${raw.validFrames} frame kamera` : '1 foto'}
                </p>
              </>
            )}
          </section>
        )}
      </div>

      {/* ====== Rekomendasi ====== */}
      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-gold-400">
              <Sparkles className="h-3.5 w-3.5" /> Hasil generate AI
            </p>
            <h2 className="text-4xl text-white">Referensi Potongan Rambut</h2>
          </div>
          {revealCount < recommendations.length && (
            <span className="flex items-center gap-2 text-xs text-ink-400">
              <Spinner className="h-4 w-4" /> Rendering {revealCount}/{recommendations.length}
            </span>
          )}
        </div>
        {recommendations.length === 0 ? (
          <EmptyState title="Galeri masih kosong" description="Belum ada referensi gaya yang cocok. Admin perlu menambahkan foto di galeri." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recommendations.map((r, i) => (
              <HairstyleCard
                key={r.hairstyle.id}
                hairstyle={r.hairstyle}
                match={r.match}
                revealed={i < revealCount}
                isFavorite={favorites.isFavorite(r.hairstyle.id)}
                onToggleFavorite={isOwner ? () => favorites.toggle(r.hairstyle.id) : undefined}
                onCompare={() => setCompareIndex(i)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ====== Kurang cocok ====== */}
      {notSuitable.length > 0 && (
        <section>
          <h2 className="mb-1 text-4xl text-white">Kurang Cocok</h2>
          <p className="mb-4 text-sm text-ink-400">Gaya berikut sebaiknya dihindari untuk wajah {FACE_SHAPE_LABEL[analysis.face_shape].toLowerCase()}.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {notSuitable.map((n) => (
              <HairstyleCard key={n.hairstyle.id} hairstyle={n.hairstyle} reason={n.reason} match={n.match} variant="not-suitable" />
            ))}
          </div>
        </section>
      )}

      <p className="pb-4 text-center text-xs text-ink-400">{DISCLAIMER}</p>

      {compareIndex !== null && (
        <CompareModal selfieUrl={selfieUrl} items={recommendations} index={compareIndex} onIndexChange={setCompareIndex} onClose={() => setCompareIndex(null)} />
      )}
    </div>
  )
}
