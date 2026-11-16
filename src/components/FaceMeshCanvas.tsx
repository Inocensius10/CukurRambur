import { useEffect, useRef } from 'react'
import type { Point } from '../lib/faceAnalysis'
import { getMeshConnections } from '../lib/faceDetector'

interface Props {
  imageUrl: string
  width: number
  height: number
  /** Landmark ternormalisasi (0..1). null = belum tersedia. */
  landmarks: Point[] | null
  /** Tampilkan garis pemindai bergerak */
  scanning?: boolean
  /** Tinggi maksimum dalam satuan dvh (lebar menyesuaikan agar rasio tetap) */
  maxHeightDvh?: number
  className?: string
}

/** Foto + overlay mesh landmark yang digambar bertahap + garis pemindai. */
export default function FaceMeshCanvas({ imageUrl, width, height, landmarks, scanning = true, maxHeightDvh = 56, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !landmarks) return
    let raf = 0
    let cancelled = false
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = width
    canvas.height = height
    const lw = Math.max(1, width / 700)

    getMeshConnections()
      .then(({ tesselation, contours }) => {
        if (cancelled) return
        const start = performance.now()
        const duration = 1600
        const draw = (now: number) => {
          const t = Math.min(1, (now - start) / duration)
          ctx.clearRect(0, 0, width, height)
          // Tesselation (tipis), muncul bertahap
          ctx.strokeStyle = 'rgba(242, 207, 133, 0.28)'
          ctx.lineWidth = lw * 0.6
          ctx.beginPath()
          const n = Math.floor(tesselation.length * t)
          for (let i = 0; i < n; i++) {
            const a = landmarks[tesselation[i][0]]
            const b = landmarks[tesselation[i][1]]
            if (!a || !b) continue
            ctx.moveTo(a.x * width, a.y * height)
            ctx.lineTo(b.x * width, b.y * height)
          }
          ctx.stroke()
          // Kontur (tebal)
          if (t > 0.4) {
            ctx.strokeStyle = `rgba(224, 168, 62, ${Math.min(1, (t - 0.4) * 2)})`
            ctx.lineWidth = lw * 1.6
            ctx.beginPath()
            for (const [i, j] of contours) {
              const a = landmarks[i]
              const b = landmarks[j]
              if (!a || !b) continue
              ctx.moveTo(a.x * width, a.y * height)
              ctx.lineTo(b.x * width, b.y * height)
            }
            ctx.stroke()
          }
          // Titik
          ctx.fillStyle = 'rgba(255, 236, 190, 0.85)'
          const pts = Math.floor(landmarks.length * t)
          for (let i = 0; i < pts; i += 2) {
            const p = landmarks[i]
            ctx.fillRect(p.x * width - lw, p.y * height - lw, lw * 2, lw * 2)
          }
          if (t < 1) raf = requestAnimationFrame(draw)
        }
        raf = requestAnimationFrame(draw)
      })
      .catch(() => {
        /* mesh hanya dekorasi; abaikan */
      })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [landmarks, width, height])

  return (
    <div className={`relative overflow-hidden rounded-3xl border border-gold-400/30 bg-ink-800 ${className}`} style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${((maxHeightDvh * width) / height).toFixed(2)}dvh)` }}>
      <img src={imageUrl} alt="Foto Anda" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-ink-900/25" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {scanning && (
        <div className="pointer-events-none absolute inset-x-0 h-24 animate-scan" style={{ top: '4%' }}>
          <div className="h-full w-full bg-gradient-to-b from-transparent via-gold-400/25 to-transparent" />
          <div className="absolute inset-x-0 top-1/2 h-0.5 bg-gold-300 shadow-[0_0_16px_4px_rgba(224,168,62,0.6)]" />
        </div>
      )}
      {/* sudut bingkai */}
      {['left-3 top-3 border-l-2 border-t-2', 'right-3 top-3 border-r-2 border-t-2', 'left-3 bottom-3 border-l-2 border-b-2', 'right-3 bottom-3 border-r-2 border-b-2'].map((c) => (
        <span key={c} className={`absolute h-7 w-7 rounded-sm border-gold-400 ${c}`} />
      ))}
    </div>
  )
}
