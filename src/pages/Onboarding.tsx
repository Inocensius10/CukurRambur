import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ContactStep, HairStep, PersonalStep, profileToValues, validateStep, valuesToUpdate, type FormErrors, type ProfileFormValues } from '../components/ProfileFields'
import { ErrorBox, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { friendlyError, supabase } from '../lib/supabase'

const STEPS = [
  { title: 'Data Diri', subtitle: 'Kenalan dulu, yuk.' },
  { title: 'Tentang Rambut', subtitle: 'Agar rekomendasi lebih tepat.' },
  { title: 'Kontak & Persetujuan', subtitle: 'Langkah terakhir.' },
] as const

export default function Onboarding() {
  const { user, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [values, setValues] = useState<ProfileFormValues>(() => profileToValues(profile))
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (profile?.onboarded) return <Navigate to="/scan" replace />

  const set = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const next = async () => {
    const e = validateStep(step, values)
    setErrors(e)
    if (Object.keys(e).length > 0) return
    if (step < 3) {
      setStep((s) => (s + 1) as 1 | 2 | 3)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!user) return
    setSaving(true)
    setError(null)
    const { error } = await supabase
      .from('profiles')
      .update({ ...valuesToUpdate(values), onboarded: true })
      .eq('id', user.id)
    if (error) {
      setSaving(false)
      return setError(friendlyError(error))
    }
    await refreshProfile()
    setSaving(false)
    toast('Profil tersimpan. Saatnya scan wajah!')
    navigate('/scan', { replace: true })
  }

  const meta = STEPS[step - 1]
  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-6">
        <div className="mb-3 flex gap-2">
          {STEPS.map((_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full transition ${i < step ? 'bg-gold-400' : 'bg-ink-700'}`} />
          ))}
        </div>
        <p className="text-xs uppercase tracking-wider text-ink-400">Langkah {step} dari 3</p>
        <h1 className="text-5xl text-white">{meta.title}</h1>
        <p className="text-sm text-ink-400">{meta.subtitle}</p>
      </div>

      <div className="card animate-fade-up" key={step}>
        {step === 1 && <PersonalStep values={values} errors={errors} set={set} />}
        {step === 2 && <HairStep values={values} errors={errors} set={set} />}
        {step === 3 && <ContactStep values={values} errors={errors} set={set} />}
        {error && <ErrorBox className="mt-5" message={error} />}
        <div className="mt-6 flex gap-3">
          {step > 1 && (
            <button type="button" className="btn btn-secondary" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)} disabled={saving}>
              <ArrowLeft className="h-4 w-4" /> Kembali
            </button>
          )}
          <button type="button" className="btn btn-primary flex-1" onClick={next} disabled={saving}>
            {saving ? <Spinner className="h-4 w-4 text-ink-900" /> : step === 3 ? <Check className="h-4 w-4" /> : null}
            {step === 3 ? 'Simpan & Mulai' : 'Lanjut'}
            {step < 3 && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  )
}
