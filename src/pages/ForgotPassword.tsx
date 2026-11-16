import { MailCheck, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox, Field, Spinner } from '../components/ui'
import { friendlyError, supabase } from '../lib/supabase'
import AuthLayout from './AuthLayout'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    setSent(true)
  }

  return (
    <AuthLayout
      title="Lupa Password"
      subtitle="Kami akan mengirim tautan untuk membuat password baru."
      footer={
        <Link to="/login" className="text-gold-400 hover:underline">
          Kembali ke Masuk
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-3 text-sm text-ink-300">
          <MailCheck className="h-10 w-10 text-gold-400" />
          <p>
            Jika <b className="text-white">{email}</b> terdaftar, tautan reset password telah dikirim. Cek kotak masuk & folder spam.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <ErrorBox message={error} />}
          <Field label="Email">
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
          </Field>
          <button className="btn btn-primary w-full" disabled={loading}>
            {loading ? <Spinner className="h-4 w-4 text-ink-900" /> : <Send className="h-4 w-4" />} Kirim tautan
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
