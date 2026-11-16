import { Camera, Check, Loader2, ScanFace } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { analyzeFrames, FaceAnalysisError, type FrameInput, type Point } from '../lib/faceAnalysis'
import { ALGORITHM_VERSION } from '../lib/faceConfig'
import { detectFrame } from '../lib/faceDetector'
import { loadImage, type CompressedImage } from '../lib/image'
import { recommendHairstyles } from '../lib/recommend'
import { SELFIE_BUCKET, friendlyError, supabase } from '../lib/supabase'
import type { Hairstyle } from '../lib/types'
import FaceMeshCanvas from './FaceMeshCanvas'
import { ErrorBox } from './ui'

const STEPS = [
  'Mendeteksi wajah…',
  'Memetakan 478 titik wajah…',
  'Menghitung proporsi & simetri…',
  'Menentukan bentuk wajah…',
  'Men-generate referensi potongan rambut…',
]
/** Satu frame kamera + focal length-nya (px) untuk koreksi perspektif. */
export interface CameraFrame {
  canvas: HTMLCanvasElement
  focalPx: number
}

const MIN_DURATION = 4800 // ms — total animasi ±4–5 detik

export default function AnalyzingScreen({
  photo,
  frames = [],
  onRetake,
}: {
  photo: CompressedImage
  /** Frame kamera (multi-frame). Kosong = foto upload (1 frame). */
  frames?: CameraFrame[]
  onRetake: () => void
}) {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [landmarks, setLandmarks] = useState<Point[] | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<{ message: string; retake: boolean } | null>(null)
  const startedRef = useRef(false)
  const mountedRef = useRef(true)

  // Timer animasi
  useEffect(() => {
    if (error) return
    const start = performance.now() - elapsed
    const id = setInterval(() => setElapsed(performance.now() - start), 60)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Pipeline analisis (dijaga agar hanya jalan sekali, termasuk di React StrictMode)
  useEffect(() => {
    if (startedRef.current || !user || !profile) return
    startedRef.current = true
    const startedAt = performance.now()

    ;(async () => {
      let uploadedPath: string | null = null
      try {
        // 1. Deteksi & analisis wajah (di browser) — multi-frame bila dari kamera
        const source = frames.length > 0 ? 'camera' : 'upload'
        const inputs: FrameInput[] = []
        if (source === 'camera') {
          for (const f of frames) {
            const input = await detectFrame(f.canvas, f.focalPx)
            inputs.push(input)
            if (input.faces.length === 1) setLandmarks((prev) => prev ?? input.faces[0])
          }
        } else {
          const input = await detectFrame(await loadImage(photo.url))
          inputs.push(input)
          if (input.faces.length >= 1) setLandmarks(input.faces[0])
        }
        const result = analyzeFrames(inputs, source)

        // 2. Upload foto & ambil galeri (paralel)
        const path = `${user.id}/${Date.now()}.jpg`
        const [upload, styles] = await Promise.all([
          supabase.storage.from(SELFIE_BUCKET).upload(path, photo.blob, { contentType: 'image/jpeg', upsert: false }),
          supabase.from('hairstyles').select('*').eq('is_active', true),
        ])
        if (upload.error) throw upload.error
        uploadedPath = path
        if (styles.error) throw styles.error

        // 3. Rekomendasi
        const recs = recommendHairstyles((styles.data ?? []) as Hairstyle[], result.shape.percentages, profile)

        // Tunggu animasi minimal selesai agar efek "generate" terasa
        const wait = MIN_DURATION - (performance.now() - startedAt)
        if (wait > 0) await new Promise((r) => setTimeout(r, wait))
        if (!mountedRef.current) {
          await supabase.storage.from(SELFIE_BUCKET).remove([path])
          return
        }

        // 4. Simpan hasil
        const { data, error } = await supabase
          .from('analyses')
          .insert({
            user_id: user.id,
            photo_path: path,
            face_shape: result.shape.primary,
            shape_scores: result.shape.percentages,
            face_score: result.balanceScore,
            symmetry_score: result.symmetry,
            proportion_score: result.proportion,
            level: result.level,
            measurements: result.measurements,
            recommended_ids: recs.map((r) => r.hairstyle.id),
            algorithm_version: ALGORITHM_VERSION,
            raw_metrics: result.rawMetrics,
            confidence: result.shape.confidence,
          })
          .select('id')
          .single()
        if (error) throw error

        setDone(true)
        await new Promise((r) => setTimeout(r, 500))
        if (mountedRef.current) navigate(`/result/${data.id}`, { replace: true, state: { fresh: true } })
      } catch (err) {
        if (uploadedPath) await supabase.storage.from(SELFIE_BUCKET).remove([uploadedPath]).catch(() => {})
        if (!mountedRef.current) return
        if (err instanceof FaceAnalysisError) {
          setError({ message: err.message, retake: err.code !== 'MODEL' })
        } else {
          console.error(err)
          setError({ message: friendlyError(err), retake: false })
        }
      }
    })()
  }, [user, profile, photo, frames, navigate])

  const timeProgress = Math.min(1, elapsed / MIN_DURATION)
  const progress = done ? 1 : Math.min(timeProgress, 0.95)
  const stepIndex = Math.min(STEPS.length - 1, Math.floor(timeProgress * STEPS.length))

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-5 text-center">
        <p className="flex items-center justify-center gap-2 text-xs uppercase tracking-[0.25em] text-gold-400">
          <ScanFace className="h-4 w-4" /> CukurAI Engine
        </p>
        <h1 className="text-4xl text-white">{error ? 'Analisis Gagal' : done ? 'Selesai!' : 'Menganalisis Wajah'}</h1>
      </div>

      <FaceMeshCanvas imageUrl={photo.url} width={photo.width} height={photo.height} landmarks={landmarks} scanning={!error && !done} className="mx-auto" />

      {error ? (
        <div className="mt-5 space-y-3">
          <ErrorBox message={error.message} />
          <button className="btn btn-primary btn-lg w-full" onClick={onRetake}>
            <Camera className="h-5 w-5" /> {error.retake ? 'Ulangi Foto' : 'Kembali'}
          </button>
        </div>
      ) : (
        <div className="mt-6">
          <div className="h-2 overflow-hidden rounded-full bg-ink-700">
            <div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300 transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="mt-1 text-right text-xs tabular-nums text-ink-400">{Math.round(progress * 100)}%</div>
          <ul className="mt-3 space-y-2">
            {STEPS.map((s, i) => {
              const state = done || i < stepIndex ? 'done' : i === stepIndex ? 'active' : 'pending'
              return (
                <li key={s} className={`flex items-center gap-3 text-sm transition ${state === 'pending' ? 'text-ink-600' : state === 'active' ? 'text-white' : 'text-ink-300'}`}>
                  <span className={`grid h-6 w-6 place-items-center rounded-full ${state === 'done' ? 'bg-gold-400 text-ink-900' : state === 'active' ? 'bg-gold-400/20' : 'bg-ink-800'}`}>
                    {state === 'done' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : state === 'active' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-400" /> : <span className="h-1.5 w-1.5 rounded-full bg-ink-600" />}
                  </span>
                  {s}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
