import { ArrowRight, Camera, LayoutGrid, ScanFace, ShieldCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Logo } from '../components/ui'
import { DISCLAIMER } from '../lib/constants'

const STEPS = [
  { icon: Camera, title: 'Ambil Selfie', text: 'Gunakan kamera depan atau unggah foto wajah tampak depan.' },
  { icon: ScanFace, title: 'Analisis 478 Titik', text: 'AI memetakan landmark wajah langsung di browser Anda.' },
  { icon: LayoutGrid, title: 'Referensi Gaya', text: 'Dapatkan potongan rambut yang cocok dengan bentuk wajah Anda.' },
]

export default function Landing() {
  const { user, profile } = useAuth()
  const cta = user ? (profile?.onboarded ? '/scan' : '/onboarding') : '/register'
  return (
    <div className="bg-barber min-h-dvh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Logo />
        {user ? (
          <Link to={cta} className="btn btn-secondary btn-sm">
            Buka Aplikasi
          </Link>
        ) : (
          <Link to="/login" className="btn btn-ghost btn-sm">
            Masuk
          </Link>
        )}
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 md:grid-cols-2 md:pt-16">
        <div className="animate-fade-up">
          <span className="badge mb-4 border border-gold-400/30 bg-gold-400/10 text-gold-300">
            <Sparkles className="h-3 w-3" /> Analisis wajah berbasis AI
          </span>
          <h1 className="text-5xl leading-[0.9] text-white min-[380px]:text-6xl sm:text-7xl">
            Temukan potongan rambut <span className="text-gradient-gold">paling cocok</span> untuk wajahmu
          </h1>
          <p className="mt-5 max-w-md text-ink-300">
            CukurAI membaca bentuk wajah, menghitung skor proporsi & simetri, lalu men-generate referensi gaya rambut yang sesuai untuk dibawa ke barbershop atau salon.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={cta} className="btn btn-primary btn-lg animate-pulse-ring">
              Mulai Analisis <ArrowRight className="h-5 w-5" />
            </Link>
            {!user && (
              <Link to="/login" className="btn btn-secondary btn-lg">
                Saya sudah punya akun
              </Link>
            )}
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-ink-400">
            <ShieldCheck className="h-4 w-4 text-gold-400" /> Deteksi wajah diproses di perangkat Anda. Foto disimpan privat.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-sm">
          <div className="absolute -inset-6 rounded-[2.5rem] bg-gold-400/10 blur-3xl" />
          <div className="relative rounded-[2rem] border border-ink-700 bg-ink-850 p-5 shadow-2xl">
            <div className="relative grid aspect-[4/5] place-items-center overflow-hidden rounded-2xl bg-gradient-to-b from-ink-700 to-ink-900">
              <svg viewBox="0 0 200 250" className="h-4/5 opacity-90" aria-hidden>
                <ellipse cx="100" cy="125" rx="62" ry="84" fill="none" stroke="#e0a83e" strokeWidth="1.5" strokeDasharray="4 5" />
                {Array.from({ length: 70 }, (_, i) => {
                  const a = (i / 70) * Math.PI * 2
                  const rr = 0.35 + ((i * 37) % 60) / 100
                  return <circle key={i} cx={100 + Math.cos(a) * 58 * rr} cy={125 + Math.sin(a) * 78 * rr} r="1.4" fill="#f2cf85" opacity="0.8" />
                })}
              </svg>
              <div className="absolute inset-x-0 h-16 animate-scan bg-gradient-to-b from-transparent via-gold-400/30 to-transparent" />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-ink-800 p-2">
                <div className="font-display text-2xl text-gold-400">Oval</div>
                <div className="text-[10px] text-ink-400">Tipe wajah</div>
              </div>
              <div className="rounded-xl bg-ink-800 p-2">
                <div className="font-display text-2xl text-white">91</div>
                <div className="text-[10px] text-ink-400">Skor</div>
              </div>
              <div className="rounded-xl bg-ink-800 p-2">
                <div className="font-display text-2xl text-white">S</div>
                <div className="text-[10px] text-ink-400">Level</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="card animate-fade-up" style={{ animationDelay: `${i * 120}ms` }}>
              <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-gold-400/10">
                <Icon className="h-5 w-5 text-gold-400" />
              </div>
              <h3 className="text-2xl text-white">
                {i + 1}. {title}
              </h3>
              <p className="mt-1 text-sm text-ink-400">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-10 text-center text-xs text-ink-400">{DISCLAIMER}</p>
      </section>
    </div>
  )
}
