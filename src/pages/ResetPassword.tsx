import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorBox, Field, FullPageLoader, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { friendlyError, supabase } from '../lib/supabase'
import AuthLayout from './AuthLayout'

/** Halaman tujuan tautan reset password dari email. */
export default function ResetPassword() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (authLoading) return <FullPageLoader />
  if (!user) {
    return (
      <AuthLayout title="Tautan tidak valid">
        <p className="mb-4 text-sm text-ink-300">Tautan reset password sudah kedaluwarsa atau tidak valid. Silakan minta tautan baru.</p>
        <Link to="/forgot-password" className="btn btn-primary w-full">
          Minta tautan baru
        </Link>
      </AuthLayout>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 6) return setError('Password minimal 6 karakter.')
    if (password !== confirm) return setError('Konfirmasi password tidak sama.')
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    toast('Password berhasil diperbarui')
    navigate('/scan', { replace: true })
  }

  return (
    <AuthLayout title="Password Baru" subtitle="Masukkan password baru untuk akun Anda.">
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Password baru" hint="Minimal 6 karakter">
          <input className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Ulangi password baru">
          <input className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <button className="btn btn-primary w-full" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4 text-ink-900" /> : <KeyRound className="h-4 w-4" />} Simpan password
        </button>
      </form>
    </AuthLayout>
  )
}
