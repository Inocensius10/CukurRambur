import { Columns2, Heart, Sparkles, XCircle } from 'lucide-react'
import { FACE_SHAPE_LABEL, MAINTENANCE_LABEL, STYLE_PREF_LABEL } from '../lib/constants'
import type { Hairstyle } from '../lib/types'
import HairstyleImage from './HairstyleImage'
import { Spinner } from './ui'

interface Props {
  hairstyle: Hairstyle
  match?: number
  reason?: string
  /** false = masih "di-generate" (skeleton) */
  revealed?: boolean
  isFavorite?: boolean
  onToggleFavorite?: () => void
  onCompare?: () => void
  variant?: 'recommended' | 'not-suitable' | 'plain'
}

export default function HairstyleCard({
  hairstyle,
  match,
  reason,
  revealed = true,
  isFavorite,
  onToggleFavorite,
  onCompare,
  variant = 'recommended',
}: Props) {
  if (!revealed) {
    return (
      <div className="overflow-hidden rounded-2xl border border-ink-700 bg-ink-850">
        <div className="relative grid aspect-[4/5] place-items-center overflow-hidden bg-ink-800">
          <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-ink-800 via-ink-700 to-ink-800" />
          <div className="relative flex flex-col items-center gap-2 text-xs text-ink-400">
            <Spinner className="h-6 w-6" />
            Men-generate…
          </div>
        </div>
        <div className="space-y-2 p-4">
          <div className="h-4 w-2/3 animate-pulse rounded bg-ink-700" />
          <div className="h-3 w-full animate-pulse rounded bg-ink-800" />
        </div>
      </div>
    )
  }

  const bad = variant === 'not-suitable'
  return (
    <article className={`group overflow-hidden rounded-2xl border bg-ink-850 ${bad ? 'border-red-500/20' : 'border-ink-700 hover:border-gold-400/40'} transition`}>
      <div className="relative">
        <HairstyleImage hairstyle={hairstyle} className={`aspect-[4/5] ${bad ? 'opacity-70 grayscale-[40%]' : ''} ${variant === 'recommended' ? 'animate-render' : ''}`} />
        {match !== undefined && !bad && (
          <span
            className={`badge absolute left-3 top-3 shadow-lg ${
              match >= 80 ? 'bg-gold-400 text-ink-900' : match >= 60 ? 'bg-white/90 text-ink-900' : 'bg-ink-700/90 text-ink-300'
            }`}
          >
            <Sparkles className="h-3 w-3" /> Kecocokan {match}%
          </span>
        )}
        {bad && (
          <span className="badge absolute left-3 top-3 bg-red-500/90 text-white">
            <XCircle className="h-3 w-3" /> Kurang Cocok{match !== undefined && match > 0 ? ` · ${match}%` : ''}
          </span>
        )}
        {onToggleFavorite && (
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-ink-900/80 backdrop-blur transition hover:scale-105"
          >
            <Heart className={`h-4.5 w-4.5 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-white'}`} />
          </button>
        )}
      </div>
      <div className="p-4">
        <h3 className="text-2xl leading-none text-white">{hairstyle.name}</h3>
        <p className="mt-2 line-clamp-3 text-sm text-ink-300">{bad ? reason : hairstyle.description || 'Gaya rambut referensi.'}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {!bad &&
            hairstyle.style_tags?.map((t) => (
              <span key={t} className="badge bg-ink-700 text-ink-300">
                {STYLE_PREF_LABEL[t] ?? t}
              </span>
            ))}
          {!bad && hairstyle.maintenance && <span className="badge bg-ink-700 text-ink-300">{MAINTENANCE_LABEL[hairstyle.maintenance]}</span>}
          {variant === 'plain' &&
            hairstyle.face_shapes.map((s) => (
              <span key={s} className="badge bg-gold-400/10 text-gold-300">
                {FACE_SHAPE_LABEL[s]}
              </span>
            ))}
        </div>
        {onCompare && !bad && (
          <button type="button" onClick={onCompare} className="btn btn-secondary btn-sm mt-4 w-full">
            <Columns2 className="h-3.5 w-3.5" /> Bandingkan dengan wajah saya
          </button>
        )}
      </div>
    </article>
  )
}
