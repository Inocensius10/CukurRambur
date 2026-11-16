import { MailCheck, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorBox, Field, Spinner } from '../components/ui'
import { friendlyError, supabase } from '../lib/supabase'
import AuthLayout from './AuthLayout'

export default function Register() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsConfirm, setNeedsConfirm] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 6) return setError('Password minimal 6 karakter.')
    if (password !== confirm) return setError('Konfirmasi password tidak sama.')
    setLoading(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/onboarding` },
    })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    // Supabase mengembalikan user tanpa identities jika email sudah terdaftar (saat konfirmasi email aktif)
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      return setError('Email sudah terdaftar. Silakan masuk.')
    }
    if (!data.session) return setNeedsConfirm(true)
    navigate('/onboarding', { replace: true })
  }

  if (needsConfirm) {
    return (
      <AuthLayout title="Cek Email Anda">
        <div className="space-y-4 text-sm text-ink-300">
          <MailCheck className="h-10 w-10 text-gold-400" />
          <p>
            Kami mengirim tautan konfirmasi ke <b className="text-white">{email}</b>. Klik tautan tersebut, lalu masuk untuk melanjutkan.
          </p>
          <p className="text-xs text-ink-400">Tidak menerima email? Cek folder spam. (Admin dapat menonaktifkan konfirmasi email di Supabase → Authentication → Providers → Email.)</p>
          <Link to="/login" className="btn btn-primary w-full">
            Ke halaman Masuk
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Daftar"
      subtitle="Buat akun untuk mulai analisis wajah."
      footer={
        <>
          Sudah punya akun?{' '}
          <Link to="/login" className="font-semibold text-gold-400 hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
        </Field>
        <Field label="Password" hint="Minimal 6 karakter">
          <input className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Ulangi Password">
          <input className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <button className="btn btn-primary w-full" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4 text-ink-900" /> : <UserPlus className="h-4 w-4" />} Daftar
        </button>
      </form>
    </AuthLayout>
  )
}
