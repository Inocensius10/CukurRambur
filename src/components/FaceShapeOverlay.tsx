import { FACE_SHAPE_LABEL } from '../lib/constants'
import type { FaceOverlay, OverlayPoint } from '../lib/faceAnalysis'
import type { FaceShape, Measurements } from '../lib/types'

type XY = [number, number]

/** Kurva halus tertutup melewati semua titik (Catmull-Rom → Bézier kubik). */
function smoothClosedPath(pts: XY[]): string {
  const n = pts.length
  if (n < 3) return ''
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const c1: XY = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: XY = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return `${d} Z`
}

/** Bentuk acuan tiap tipe wajah dalam kotak satuan (0..1), searah jarum jam dari atas. */
const SHAPE_TEMPLATES: Record<FaceShape, XY[]> = {
  oval: [[0.5, 0], [0.85, 0.1], [1, 0.38], [0.93, 0.66], [0.74, 0.89], [0.5, 1], [0.26, 0.89], [0.07, 0.66], [0, 0.38], [0.15, 0.1]],
  round: [[0.5, 0], [0.86, 0.12], [1, 0.45], [0.9, 0.8], [0.5, 1], [0.1, 0.8], [0, 0.45], [0.14, 0.12]],
  square: [[0.5, 0], [0.9, 0.02], [1, 0.18], [1, 0.72], [0.93, 0.9], [0.5, 1], [0.07, 0.9], [0, 0.72], [0, 0.18], [0.1, 0.02]],
  heart: [[0.5, 0.03], [0.88, 0.03], [1, 0.28], [0.88, 0.6], [0.5, 1], [0.12, 0.6], [0, 0.28], [0.12, 0.03]],
  oblong: [[0.5, 0], [0.86, 0.04], [0.98, 0.2], [1, 0.5], [0.96, 0.8], [0.76, 0.97], [0.5, 1], [0.24, 0.97], [0.04, 0.8], [0, 0.5], [0.02, 0.2], [0.14, 0.04]],
  diamond: [[0.5, 0], [0.76, 0.17], [1, 0.45], [0.8, 0.76], [0.5, 1], [0.2, 0.76], [0, 0.45], [0.24, 0.17]],
} // prettier-ignore

const COLORS = {
  contour: '#e0a83e',
  template: '#ffffff',
  forehead: '#a98bf5',
  cheek: '#5aa9e6',
  jaw: '#f97362',
  chin: '#7bd389',
  height: '#f2cf85',
}

const fmt = (n: number) => n.toFixed(2).replace('.', ',')

interface Props {
  imageUrl: string | null
  overlay: FaceOverlay
  shape: FaceShape
  ratios: Measurements['ratios']
  showLines: boolean
}

/** Foto selfie + garis bentuk wajah sebagai bukti visual hasil analisis. */
export default function FaceShapeOverlay({ imageUrl, overlay, shape, ratios, showLines }: Props) {
  const W = 1000
  const H = W / (overlay.aspect || 0.8)
  const P = (p: OverlayPoint): XY => [p[0] * W, p[1] * H]
  const contour = overlay.contour.map(P)
  const pts = Object.fromEntries(Object.entries(overlay.points).map(([k, v]) => [k, P(v)])) as Record<keyof FaceOverlay['points'], XY>

  // Kotak wajah untuk bentuk acuan
  const xs = contour.map((p) => p[0])
  const ys = contour.map((p) => p[1])
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  const template = SHAPE_TEMPLATES[shape].map(([u, v]): XY => [box.x + u * box.w, box.y + v * box.h])

  // Ukuran garis & teks mengikuti lebar wajah (bukan foto) agar terbaca di semua jarak
  const stroke = Math.min(9, Math.max(2.5, box.w / 130))
  const font = Math.min(56, Math.max(18, box.w / 14))

  // below = label di bawah garis (agar tidak bertumpuk dengan label di atasnya)
  const widthLines: Array<{ a: XY; b: XY; color: string; label: string; below?: boolean }> = [
    { a: pts.foreheadA, b: pts.foreheadB, color: COLORS.forehead, label: `Dahi ${fmt(ratios.R2)}` },
    { a: pts.cheekA, b: pts.cheekB, color: COLORS.cheek, label: 'Tulang pipi 1,00' },
    { a: pts.jawA, b: pts.jawB, color: COLORS.jaw, label: `Rahang ${fmt(ratios.R3)}` },
    { a: pts.chinA, b: pts.chinB, color: COLORS.chin, label: `Dagu ${fmt(ratios.R3 * ratios.R4)}`, below: true },
  ]

  /** Busur sudut rahang di titik `at`, antara arah ke `a` dan ke `b`. */
  const arc = (at: XY, a: XY, b: XY, r: number) => {
    const ang = (p: XY) => Math.atan2(p[1] - at[1], p[0] - at[0])
    const a1 = ang(a)
    const a2 = ang(b)
    let delta = a2 - a1
    while (delta > Math.PI) delta -= 2 * Math.PI
    while (delta < -Math.PI) delta += 2 * Math.PI
    const s: XY = [at[0] + r * Math.cos(a1), at[1] + r * Math.sin(a1)]
    const e: XY = [at[0] + r * Math.cos(a1 + delta), at[1] + r * Math.sin(a1 + delta)]
    // Label sudut diletakkan di LUAR wajah, sejajar titik rahang
    const outward = at[0] < pts.top[0] ? -1 : 1
    return {
      d: `M ${s[0].toFixed(1)} ${s[1].toFixed(1)} A ${r} ${r} 0 0 ${delta > 0 ? 1 : 0} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`,
      label: [at[0] + outward * (r * 0.4 + font * 1.3), at[1] - r * 0.3] as XY,
    }
  }
  const arcR = box.w * 0.09
  const arcs = [arc(pts.jawA, pts.cheekA, pts.chin, arcR), arc(pts.jawB, pts.cheekB, pts.chin, arcR)]

  /** Jaga label tetap di dalam gambar (wajah bisa dekat tepi foto). */
  const clampY = (y: number) => Math.min(H - font * 0.35, Math.max(font * 1.05, y))

  const textProps = {
    fontFamily: 'Inter, sans-serif',
    fontSize: font,
    fontWeight: 700,
    stroke: 'rgba(0,0,0,0.75)',
    strokeWidth: font * 0.22,
    paintOrder: 'stroke' as const,
    strokeLinejoin: 'round' as const,
  }

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-gold-400/30 bg-ink-800" style={{ aspectRatio: `${overlay.aspect}` }}>
      {imageUrl ? (
        <img src={imageUrl} alt="Foto Anda" className="absolute inset-0 h-full w-full" />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-xs text-ink-400">Foto tidak tersedia</div>
      )}
      {showLines && (
        <svg viewBox={`0 0 ${W} ${H.toFixed(1)}`} className="absolute inset-0 h-full w-full" role="img" aria-label={`Garis bentuk wajah, acuan ${FACE_SHAPE_LABEL[shape]}`}>
          {/* Bentuk acuan (putus-putus) */}
          <path d={smoothClosedPath(template)} fill="none" stroke={COLORS.template} strokeOpacity={0.85} strokeWidth={stroke * 0.8} strokeDasharray={`${stroke * 4} ${stroke * 3}`} className="animate-fade-up" />

          {/* Kontur wajah asli */}
          <path d={smoothClosedPath(contour)} fill={COLORS.contour} fillOpacity={0.08} stroke={COLORS.contour} strokeWidth={stroke} strokeLinejoin="round" pathLength={1} className="draw-line" />

          {/* Panjang wajah */}
          <line x1={pts.top[0]} y1={pts.top[1]} x2={pts.chin[0]} y2={pts.chin[1]} stroke={COLORS.height} strokeWidth={stroke * 0.7} strokeDasharray={`${stroke * 2} ${stroke * 2}`} />
          <text x={pts.top[0]} y={clampY(pts.top[1] - font * 0.6)} textAnchor="middle" fill={COLORS.height} {...textProps}>
            Panjang {fmt(ratios.R1)}×
          </text>

          {/* Garis lebar */}
          {widthLines.map((l, i) => (
            <g key={l.label} className="draw-line-delay" style={{ animationDelay: `${0.9 + i * 0.25}s` }}>
              <line x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} stroke={l.color} strokeWidth={stroke * 0.9} strokeLinecap="round" />
              <circle cx={l.a[0]} cy={l.a[1]} r={stroke * 1.4} fill={l.color} />
              <circle cx={l.b[0]} cy={l.b[1]} r={stroke * 1.4} fill={l.color} />
              <text x={(l.a[0] + l.b[0]) / 2} y={clampY((l.a[1] + l.b[1]) / 2 + (l.below ? font * 1.15 : -font * 0.45))} textAnchor="middle" fill={l.color} {...textProps}>
                {l.label}
              </text>
            </g>
          ))}

          {/* Sudut rahang */}
          {ratios.R5 !== undefined &&
            arcs.map((a, i) => (
              <g key={i} className="draw-line-delay" style={{ animationDelay: '2s' }}>
                <path d={a.d} fill="none" stroke={COLORS.jaw} strokeWidth={stroke * 0.8} />
                <text x={a.label[0]} y={a.label[1] + font * 0.35} textAnchor="middle" fill={COLORS.jaw} {...textProps} fontSize={font * 0.85}>
                  {Math.round(ratios.R5!)}°
                </text>
              </g>
            ))}
        </svg>
      )}
    </div>
  )
}

const LEGEND = [
  { color: COLORS.contour, label: 'Kontur wajah Anda', dashed: false },
  { color: COLORS.template, label: 'Bentuk acuan', dashed: true },
  { color: COLORS.forehead, label: 'Dahi', dashed: false },
  { color: COLORS.cheek, label: 'Tulang pipi', dashed: false },
  { color: COLORS.jaw, label: 'Rahang & sudutnya', dashed: false },
  { color: COLORS.chin, label: 'Dagu', dashed: false },
]

export function FaceShapeLegend({ shape }: { shape: FaceShape }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-ink-300">
        {LEGEND.map((l) => (
          <span key={l.label} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: l.color, borderStyle: l.dashed ? 'dashed' : 'solid' }} />
            {l.dashed ? `${l.label} (${FACE_SHAPE_LABEL[shape]})` : l.label}
          </span>
        ))}
      </div>
      <p className="text-[11px] leading-snug text-ink-400">
        Angka lebar = perbandingan terhadap lebar tulang pipi (1,00). Garis emas digambar dari titik tepi wajah yang terdeteksi;
        makin mirip dengan garis putus-putus, makin kuat bentuk {FACE_SHAPE_LABEL[shape]}.
      </p>
    </div>
  )
}
