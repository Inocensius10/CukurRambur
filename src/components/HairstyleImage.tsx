import { useState } from 'react'
import { hairstyleImageUrl } from '../lib/supabase'
import type { Hairstyle } from '../lib/types'

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Ilustrasi pengganti untuk gaya yang belum punya foto (placeholder). */
export function PlaceholderArt({ name, gender }: { name: string; gender: Hairstyle['gender'] }) {
  const h = hash(name)
  const hue = 25 + (h % 30) // nuansa emas/amber
  const variant = h % 3
  const long = gender === 'female'
  return (
    <svg viewBox="0 0 300 375" className="h-full w-full" role="img" aria-label={`Ilustrasi ${name}`}>
      <defs>
        <linearGradient id={`g${h}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${hue} 30% 16%)`} />
          <stop offset="1" stopColor="#111" />
        </linearGradient>
      </defs>
      <rect width="300" height="375" fill={`url(#g${h})`} />
      <g opacity="0.12" stroke={`hsl(${hue} 70% 60%)`}>
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} x1={-50 + i * 50} y1="0" x2={50 + i * 50} y2="375" strokeWidth="14" />
        ))}
      </g>
      {/* leher & bahu */}
      <path d="M95 375c0-55 25-75 55-75s55 20 55 75z" fill="#2b2b2b" />
      <rect x="133" y="245" width="34" height="50" rx="12" fill="#3a3a3a" />
      {/* rambut belakang (panjang) */}
      {long && <path d={variant === 0 ? 'M88 150c-8 90 2 160 22 190h80c20-30 30-100 22-190z' : 'M92 150c-6 60 0 105 14 125h88c14-20 20-65 14-125z'} fill={`hsl(${hue} 55% 32%)`} />}
      {/* wajah */}
      <ellipse cx="150" cy="185" rx="52" ry="66" fill="#454545" />
      {/* rambut depan */}
      <path
        d={
          variant === 0
            ? 'M96 175c-6-60 26-92 58-92s60 26 54 92c-10-30-30-46-56-46s-44 14-56 46z'
            : variant === 1
              ? 'M98 170c-4-55 24-86 56-86 36 0 56 30 50 86-8-22-22-38-54-40-24 0-40 14-52 40z'
              : 'M100 165c0-50 20-80 54-80 34 0 52 26 50 80-14-40-90-40-104 0z'
        }
        fill={`hsl(${hue} 65% 45%)`}
      />
      <text x="150" y="44" textAnchor="middle" fontFamily="Bebas Neue, sans-serif" fontSize="26" letterSpacing="2" fill={`hsl(${hue} 80% 70%)`}>
        {name.toUpperCase().slice(0, 22)}
      </text>
      <text x="150" y="66" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="11" fill="#888">
        contoh placeholder
      </text>
    </svg>
  )
}

export default function HairstyleImage({ hairstyle, className = '' }: { hairstyle: Pick<Hairstyle, 'name' | 'gender' | 'image_path'>; className?: string }) {
  const [failed, setFailed] = useState(false)
  const url = hairstyleImageUrl(hairstyle.image_path)
  return (
    <div className={`relative overflow-hidden bg-ink-800 ${className}`}>
      {url && !failed ? (
        <img src={url} alt={hairstyle.name} loading="lazy" crossOrigin="anonymous" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <PlaceholderArt name={hairstyle.name} gender={hairstyle.gender} />
      )}
    </div>
  )
}
