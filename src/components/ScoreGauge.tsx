import { useEffect, useState } from 'react'

/** Gauge setengah lingkaran 0–100. */
export default function ScoreGauge({
  score,
  label = 'Skor',
  uncertainty,
  caption,
}: {
  score: number
  label?: string
  /** Tampilkan "82 ± 3" */
  uncertainty?: number | null
  caption?: string
}) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setShown(score), 80)
    return () => clearTimeout(t)
  }, [score])
  const r = 80
  const circumference = Math.PI * r
  const offset = circumference * (1 - Math.min(100, Math.max(0, shown)) / 100)
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 115" className="w-full max-w-[220px]" role="img" aria-label={`${label} ${score}${uncertainty ? ` plus minus ${uncertainty}` : ''} dari 100`}>
        <defs>
          <linearGradient id="gauge-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#a4721d" />
            <stop offset="1" stopColor="#f2cf85" />
          </linearGradient>
        </defs>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#2a2a2a" strokeWidth="16" strokeLinecap="round" />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke="url(#gauge-grad)"
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)' }}
        />
        <text x="100" y="92" textAnchor="middle" fontFamily="Bebas Neue, sans-serif" fontSize="48" fill="#fff">
          {score}
          {uncertainty ? (
            <tspan fontSize="22" fill="#b5b5b5" dx="4">
              ±{uncertainty}
            </tspan>
          ) : null}
        </text>
        <text x="100" y="112" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10" fill="#8a8a8a">
          dari 100
        </text>
      </svg>
      <span className="mt-1 text-center text-xs uppercase tracking-wider text-ink-400">{label}</span>
      {caption && <span className="mt-1 text-center text-[10px] leading-snug text-ink-400">{caption}</span>}
    </div>
  )
}
