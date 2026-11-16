import { Eye, EyeOff, LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBox, Field, Spinner } from '../components/ui'
import { friendlyError, supabase } from '../lib/supabase'
import AuthLayout from './AuthLayout'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    navigate(from || '/scan', { replace: true })
  }

  return (
    <AuthLayout
      title="Masuk"
      subtitle="Selamat datang kembali di CukurAI."
      footer={
        <>
          Belum punya akun?{' '}
          <Link to="/register" className="font-semibold text-gold-400 hover:underline">
            Daftar
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
        </Field>
        <Field label="Password">
          <div className="relative">
            <input className="input pr-10" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-label="Tampilkan password">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        <div className="text-right">
          <Link to="/forgot-password" className="text-xs text-ink-400 hover:text-gold-400">
            Lupa password?
          </Link>
        </div>
        <button className="btn btn-primary w-full" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4 text-ink-900" /> : <LogIn className="h-4 w-4" />} Masuk
        </button>
      </form>
    </AuthLayout>
  )
}
