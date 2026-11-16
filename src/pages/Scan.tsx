import { Camera, CameraOff, ImageUp, Lightbulb, RefreshCw, ShieldCheck, SwitchCamera } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import AnalyzingScreen, { type CameraFrame } from '../components/AnalyzingScreen'
import { EmptyState, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { FACE_CONFIG } from '../lib/faceConfig'
import { loadFaceLandmarker } from '../lib/faceDetector'
import { compressImage, type CompressedImage } from '../lib/image'

const TIPS = [
  'Hadapkan wajah lurus ke kamera, tidak menoleh atau miring.',
  'Rapikan rambut dari dahi agar garis wajah terlihat.',
  'Gunakan cahaya terang & merata, hindari bayangan keras.',
  'Lepas kacamata/masker dan pastikan hanya ada satu wajah.',
  'Saat menekan Ambil Foto, tahan kepala diam ±1 detik.',
]

export default function Scan() {
  const { profile } = useAuth()
  const [photo, setPhoto] = useState<CompressedImage | null>(null)
  /** Frame-frame kamera untuk analisis multi-frame (kosong = foto upload). */
  const [frames, setFrames] = useState<CameraFrame[]>([])
  /** Progres perekaman multi-frame (null = tidak sedang merekam). */
  const [capturing, setCapturing] = useState<number | null>(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [processingFile, setProcessingFile] = useState(false)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Muat model lebih awal agar analisis terasa cepat
  useEffect(() => {
    loadFaceLandmarker().catch(() => {})
  }, [])

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  const startCamera = async (mode: 'user' | 'environment' = facing) => {
    setCameraError(null)
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        window.isSecureContext
          ? 'Browser ini tidak mendukung akses kamera. Silakan unggah foto.'
          : 'Kamera hanya bisa diakses lewat HTTPS atau localhost. Silakan unggah foto.',
      )
      return
    }
    setCameraStarting(true)
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      })
      streamRef.current = stream
      setFacing(mode)
      setCameraOn(true)
      // Tunggu elemen video ter-render
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
    } catch (err) {
      const name = (err as DOMException)?.name
      setCameraError(
        name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser, atau unggah foto.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'Kamera tidak ditemukan di perangkat ini. Silakan unggah foto.'
            : 'Kamera tidak dapat dibuka (mungkin sedang dipakai aplikasi lain). Silakan unggah foto.',
      )
    } finally {
      setCameraStarting(false)
    }
  }

  // Pastikan stream terpasang setelah video muncul
  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [cameraOn])

  /** Ambil satu frame video yang dipotong 4:5 di tengah (sesuai panduan oval). */
  const grabFrame = (video: HTMLVideoElement, maxSize: number): CameraFrame | null => {
    const vw = video.videoWidth
    const vh = video.videoHeight
    const targetRatio = 4 / 5
    let sw = vw
    let sh = vh
    if (vw / vh > targetRatio) sw = Math.round(vh * targetRatio)
    else sh = Math.round(vw / targetRatio)
    const sx = Math.round((vw - sw) / 2)
    const sy = Math.round((vh - sh) / 2)
    const scale = Math.min(1, maxSize / Math.max(sw, sh))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(sw * scale)
    canvas.height = Math.round(sh * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    if (facing === 'user') {
      // Cerminkan agar sama dengan yang terlihat di layar
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
    // Focal length dihitung dari resolusi video ASLI (sebelum dipotong), lalu ikut diskalakan
    const focalVideo = (FACE_CONFIG.perspective.focal35mm / 36) * Math.max(vw, vh)
    return { canvas, focalPx: focalVideo * scale }
  }

  /** Rekam ±1 detik (15 frame) agar hasil = median beberapa frame, bukan satu jepretan. */
  const capture = async () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) {
      setError('Kamera belum siap. Tunggu sebentar lalu coba lagi.')
      return
    }
    setError(null)
    const { cameraFrames, cameraDurationMs } = FACE_CONFIG.multiFrame
    try {
      const main = grabFrame(video, 4096)
      if (!main) throw new Error('Browser tidak mendukung canvas.')
      const collected: CameraFrame[] = []
      setCapturing(0)
      for (let i = 0; i < cameraFrames; i++) {
        const f = grabFrame(video, 720)
        if (f) collected.push(f)
        setCapturing(i + 1)
        if (i < cameraFrames - 1) await new Promise((r) => setTimeout(r, cameraDurationMs / (cameraFrames - 1)))
      }
      const img = await compressImage(main.canvas)
      stopCamera()
      setFrames(collected)
      setPhoto(img)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCapturing(null)
    }
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    if (file.size > 25 * 1024 * 1024) {
      setError('Ukuran file terlalu besar (maks 25 MB).')
      return
    }
    setProcessingFile(true)
    try {
      const img = await compressImage(file)
      stopCamera()
      setFrames([])
      setPhoto(img)
    } catch (err) {
      setError((err as Error).message || 'Gambar tidak dapat dibaca.')
    } finally {
      setProcessingFile(false)
    }
  }

  const reset = useCallback(() => {
    setFrames([])
    setPhoto((p) => {
      if (p) URL.revokeObjectURL(p.url)
      return null
    })
  }, [])

  if (profile && !profile.consent) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Persetujuan diperlukan"
        description="Untuk menganalisis dan menyimpan foto, Anda perlu menyetujui penyimpanan data di halaman Profil."
        action={
          <Link to="/profile" className="btn btn-primary">
            Buka Profil
          </Link>
        }
      />
    )
  }

  if (photo) return <AnalyzingScreen photo={photo} frames={frames} onRetake={reset} />

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Scan Wajah" subtitle="Ambil selfie atau unggah foto wajah tampak depan." />

      <div className="relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-3xl border border-ink-700 bg-ink-850">
        {cameraOn ? (
          <>
            <video ref={videoRef} playsInline muted autoPlay className={`absolute inset-0 h-full w-full object-cover ${facing === 'user' ? 'mirror' : ''}`} />
            {/* Panduan oval wajah */}
            <svg viewBox="0 0 400 500" className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
              <defs>
                <mask id="oval-mask">
                  <rect width="400" height="500" fill="white" />
                  <ellipse cx="200" cy="235" rx="128" ry="168" fill="black" />
                </mask>
              </defs>
              <rect width="400" height="500" fill="rgba(0,0,0,0.5)" mask="url(#oval-mask)" />
              <ellipse cx="200" cy="235" rx="128" ry="168" fill="none" stroke="#e0a83e" strokeWidth="3" strokeDasharray="10 8" />
            </svg>
            <p className="absolute inset-x-0 bottom-4 text-center text-sm font-medium text-white drop-shadow">Posisikan wajah di dalam oval</p>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="grid h-20 w-20 place-items-center rounded-full bg-gold-400/10">
              {cameraError ? <CameraOff className="h-9 w-9 text-ink-400" /> : <Camera className="h-9 w-9 text-gold-400" />}
            </div>
            <p className="max-w-xs text-sm text-ink-400">{cameraError ?? 'Aktifkan kamera depan untuk selfie, atau unggah foto dari galeri.'}</p>
          </div>
        )}
        {capturing !== null && (
          <div className="absolute inset-x-0 top-4 mx-auto w-fit rounded-full bg-ink-900/85 px-4 py-2 text-sm font-medium text-gold-300 backdrop-blur">
            Tahan posisi… {Math.round((capturing / FACE_CONFIG.multiFrame.cameraFrames) * 100)}%
          </div>
        )}
        {(cameraStarting || processingFile) && (
          <div className="absolute inset-0 grid place-items-center bg-ink-900/70">
            <Spinner className="h-8 w-8" />
          </div>
        )}
      </div>

      {error && <ErrorBox className="mt-4" message={error} />}

      <div className="mt-5 grid gap-3">
        {cameraOn ? (
          <div className="flex gap-3">
            <button className="btn btn-secondary" onClick={() => startCamera(facing === 'user' ? 'environment' : 'user')} title="Ganti kamera">
              <SwitchCamera className="h-5 w-5" />
            </button>
            <button className="btn btn-primary btn-lg flex-1 animate-pulse-ring" onClick={capture} disabled={capturing !== null}>
              <Camera className="h-5 w-5" /> {capturing !== null ? 'Merekam…' : 'Ambil Foto'}
            </button>
            <button className="btn btn-secondary" onClick={stopCamera} title="Matikan kamera">
              <CameraOff className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <button className="btn btn-primary btn-lg" onClick={() => startCamera('user')} disabled={cameraStarting}>
            {cameraError ? <RefreshCw className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
            {cameraError ? 'Coba buka kamera lagi' : 'Buka Kamera'}
          </button>
        )}
        <button className="btn btn-secondary btn-lg" onClick={() => fileRef.current?.click()} disabled={processingFile}>
          <ImageUp className="h-5 w-5" /> Unggah Foto
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
      </div>

      <div className="card mt-6">
        <h2 className="mb-3 flex items-center gap-2 text-2xl text-gold-400">
          <Lightbulb className="h-5 w-5" /> Tips foto terbaik
        </h2>
        <ul className="space-y-2 text-sm text-ink-300">
          {TIPS.map((t) => (
            <li key={t} className="flex gap-2">
              <span className="text-gold-400">•</span> {t}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
