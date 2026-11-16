import { Download, ExternalLink, FlaskConical, ScanFace } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import LevelBadge from '../components/LevelBadge'
import { EmptyState, ErrorBox, FullPageLoader, PageHeader } from '../components/ui'
import { CALIBRATION_COLUMNS, toCalibrationRow } from '../lib/calibration'
import { ALGORITHM_VERSION } from '../lib/faceConfig'
import { downloadCsv, toCsv } from '../lib/csv'
import { FACE_SHAPE_LABEL, FACE_SHAPES, LEVELS } from '../lib/constants'
import { formatDate } from '../lib/format'
import { friendlyError, supabase } from '../lib/supabase'
import { useToast } from '../hooks/useToast'
import type { Analysis, Profile } from '../lib/types'

type Row = Analysis & { profiles: Pick<Profile, 'full_name' | 'email' | 'gender' | 'age' | 'occupation'> | null }
const PAGE_SIZE = 25

export default function AdminAnalyses() {
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [shape, setShape] = useState('')
  const [level, setLevel] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase
      .from('analyses')
      .select('*, profiles(full_name, email, gender, age, occupation)')
      .order('created_at', { ascending: false })
      .limit(5000)
    if (error) setError(friendlyError(error))
    else setRows((data ?? []) as Row[])
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const fromT = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity
    const toT = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity
    return rows.filter((r) => {
      const t = new Date(r.created_at).getTime()
      return (!shape || r.face_shape === shape) && (!level || r.level === level) && t >= fromT && t <= toT
    })
  }, [rows, shape, level, from, to])

  useEffect(() => setPage(0), [shape, level, from, to])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageRows = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const exportCsv = () => {
    const data = filtered.map((r) => ({
      id: r.id,
      tanggal: r.created_at,
      nama: r.profiles?.full_name ?? '',
      email: r.profiles?.email ?? '',
      gender: r.profiles?.gender ?? '',
      umur: r.profiles?.age ?? '',
      pekerjaan: r.profiles?.occupation ?? '',
      bentuk_wajah: FACE_SHAPE_LABEL[r.face_shape],
      ...Object.fromEntries(FACE_SHAPES.map((s) => [`persen_${s}`, r.shape_scores?.[s] ?? 0])),
      skor_wajah: r.face_score,
      skor_simetri: r.symmetry_score,
      skor_proporsi: r.proportion_score,
      level: r.level,
      versi_rumus: r.algorithm_version ?? 'v1',
      keyakinan: r.confidence ?? '',
      rasio_R1: r.measurements?.ratios?.R1 ?? '',
      rasio_R2: r.measurements?.ratios?.R2 ?? '',
      rasio_R3: r.measurements?.ratios?.R3 ?? '',
      rasio_R4: r.measurements?.ratios?.R4 ?? '',
      sudut_rahang_R5: r.measurements?.ratios?.R5 ?? '',
      jumlah_rekomendasi: r.recommended_ids?.length ?? 0,
    }))
    downloadCsv(`cukurai-analisis-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(data))
  }

  const v2Count = rows.filter((r) => r.algorithm_version === ALGORITHM_VERSION && r.raw_metrics).length

  /** CSV raw_metrics semua hasil v2 → bahan `npm run calibrate`. */
  const exportCalibration = () => {
    const data = rows.map(toCalibrationRow).filter((x): x is Record<string, unknown> => x !== null)
    if (data.length === 0) {
      toast(`Belum ada hasil analisis versi ${ALGORITHM_VERSION} untuk dikalibrasi.`, 'info')
      return
    }
    downloadCsv(`cukurai-kalibrasi-${ALGORITHM_VERSION}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(data, [...CALIBRATION_COLUMNS]))
    toast(`${data.length} baris data kalibrasi diekspor`)
  }

  if (loading) return <FullPageLoader label="Memuat analisis…" />
  if (error) return <ErrorBox message={error} onRetry={load} />

  return (
    <div>
      <PageHeader
        title="Hasil Analisis"
        subtitle={`${filtered.length} dari ${rows.length} analisis`}
        action={
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secondary btn-sm" onClick={exportCalibration} title="raw_metrics semua hasil v2 untuk scripts/calibrate.ts">
              <FlaskConical className="h-4 w-4" /> Export data kalibrasi ({v2Count})
            </button>
            <button className="btn btn-secondary btn-sm" onClick={exportCsv} disabled={filtered.length === 0}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <select className="input" value={shape} onChange={(e) => setShape(e.target.value)}>
          <option value="">Semua bentuk</option>
          {FACE_SHAPES.map((s) => (
            <option key={s} value={s}>
              {FACE_SHAPE_LABEL[s]}
            </option>
          ))}
        </select>
        <select className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">Semua level</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l === 'Sempurna' ? 'Sempurna' : `Level ${l}`}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari tanggal" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai tanggal" />
        <button
          className="btn btn-ghost col-span-2 md:col-span-1"
          onClick={() => {
            setShape('')
            setLevel('')
            setFrom('')
            setTo('')
          }}
        >
          Reset filter
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={ScanFace} title="Tidak ada data" description="Belum ada analisis yang cocok dengan filter." />
      ) : (
        <>
          <div className="card overflow-x-auto p-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Pengguna</th>
                  <th>Bentuk</th>
                  <th>Skor</th>
                  <th>Simetri</th>
                  <th>Proporsi</th>
                  <th>Level</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.id} className="hover:bg-ink-800/50">
                    <td className="whitespace-nowrap text-ink-400">{formatDate(r.created_at)}</td>
                    <td>
                      <Link to={`/admin/users/${r.user_id}`} className="hover:text-gold-300">
                        {r.profiles?.full_name || r.profiles?.email || '—'}
                      </Link>
                    </td>
                    <td>
                      {FACE_SHAPE_LABEL[r.face_shape]} <span className="text-xs text-ink-400">{r.shape_scores?.[r.face_shape]}%</span>
                    </td>
                    <td className="tabular-nums">{r.face_score}</td>
                    <td className="tabular-nums">{r.symmetry_score}</td>
                    <td className="tabular-nums">{r.proportion_score}</td>
                    <td>
                      <LevelBadge level={r.level} size="sm" />
                    </td>
                    <td>
                      <Link to={`/result/${r.id}`} className="text-ink-400 hover:text-gold-400" aria-label="Lihat hasil">
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <button className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Sebelumnya
              </button>
              <span className="text-ink-400">
                Halaman {page + 1} / {pageCount}
              </span>
              <button className="btn btn-secondary btn-sm" disabled={page >= pageCount - 1} onClick={() => setPage((p) => p + 1)}>
                Berikutnya
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
