import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect } from 'react'
import type { ScoredHairstyle } from '../lib/recommend'
import HairstyleImage from './HairstyleImage'
import { Spinner } from './ui'

interface Props {
  selfieUrl: string | null
  items: ScoredHairstyle[]
  index: number
  onIndexChange: (i: number) => void
  onClose: () => void
}

/** Mode perbandingan: selfie di kiri, referensi di kanan. */
export default function CompareModal({ selfieUrl, items, index, onIndexChange, onClose }: Props) {
  const current = items[index]
  const prev = () => onIndexChange((index - 1 + items.length) % items.length)
  const next = () => onIndexChange((index + 1) % items.length)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  })

  if (!current) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="relative w-full max-w-3xl animate-fade-up rounded-3xl border border-ink-700 bg-ink-900 p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-ink-400">Mode Perbandingan</p>
            <h2 className="text-3xl text-white">{current.hairstyle.name}</h2>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <figure>
            <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-ink-800">
              {selfieUrl ? <img src={selfieUrl} alt="Wajah Anda" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Spinner /></div>}
            </div>
            <figcaption className="mt-2 text-center text-xs text-ink-400">Wajah Anda</figcaption>
          </figure>
          <figure>
            <HairstyleImage key={current.hairstyle.id} hairstyle={current.hairstyle} className="aspect-[4/5] animate-render rounded-2xl" />
            <figcaption className="mt-2 text-center text-xs text-gold-300">Referensi · Kecocokan {current.match}%</figcaption>
          </figure>
        </div>
        <p className="mt-4 text-sm text-ink-300">{current.hairstyle.description}</p>
        {items.length > 1 && (
          <div className="mt-4 flex items-center justify-between">
            <button className="btn btn-secondary btn-sm" onClick={prev}>
              <ChevronLeft className="h-4 w-4" /> Sebelumnya
            </button>
            <span className="text-xs text-ink-400">
              {index + 1} / {items.length}
            </span>
            <button className="btn btn-secondary btn-sm" onClick={next}>
              Berikutnya <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
