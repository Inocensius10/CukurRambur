import { Save, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ContactStep, HairStep, PersonalStep, profileToValues, validateAll, valuesToUpdate, type FormErrors, type ProfileFormValues } from '../components/ProfileFields'
import { ErrorBox, PageHeader, Spinner } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { SELFIE_BUCKET, friendlyError, supabase } from '../lib/supabase'

export default function Profile() {
  const { user, profile, refreshProfile } = useAuth()
  const toast = useToast()
  const [values, setValues] = useState<ProfileFormValues>(() => profileToValues(profile))
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validateAll(values)
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      setError('Periksa kembali isian yang ditandai merah.')
      return
    }
    if (!user) return
    setSaving(true)
    setError(null)
    const { error } = await supabase.from('profiles').update(valuesToUpdate(values)).eq('id', user.id)
    setSaving(false)
    if (error) return setError(friendlyError(error))
    await refreshProfile()
    toast('Profil berhasil diperbarui')
  }

  const deleteAllData = async () => {
    if (!user) return
    if (!window.confirm('Hapus SEMUA riwayat analisis dan foto selfie Anda? Tindakan ini tidak bisa dibatalkan.')) return
    setDeleting(true)
    try {
      const { data: files, error: listErr } = await supabase.storage.from(SELFIE_BUCKET).list(user.id, { limit: 1000 })
      if (listErr) throw listErr
      if (files && files.length > 0) {
        const { error: rmErr } = await supabase.storage.from(SELFIE_BUCKET).remove(files.map((f) => `${user.id}/${f.name}`))
        if (rmErr) throw rmErr
      }
      const { error: delErr } = await supabase.from('analyses').delete().eq('user_id', user.id)
      if (delErr) throw delErr
      toast('Semua riwayat & foto telah dihapus')
    } catch (err) {
      toast(friendlyError(err), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Profil Saya" subtitle={profile?.email ?? undefined} />
      <form onSubmit={save} className="space-y-5">
        <section className="card">
          <h2 className="mb-4 text-2xl text-gold-400">Data Diri</h2>
          <PersonalStep values={values} errors={errors} set={set} />
        </section>
        <section className="card">
          <h2 className="mb-4 text-2xl text-gold-400">Tentang Rambut</h2>
          <HairStep values={values} errors={errors} set={set} />
        </section>
        <section className="card">
          <h2 className="mb-4 text-2xl text-gold-400">Kontak & Persetujuan</h2>
          <ContactStep values={values} errors={errors} set={set} />
        </section>
        {error && <ErrorBox message={error} />}
        <button className="btn btn-primary btn-lg w-full" disabled={saving}>
          {saving ? <Spinner className="h-4 w-4 text-ink-900" /> : <Save className="h-4 w-4" />} Simpan Perubahan
        </button>
      </form>

      <section className="card mt-8 border-red-500/20">
        <h2 className="text-2xl text-red-300">Privasi & Data</h2>
        <p className="mt-1 text-sm text-ink-400">Hapus semua riwayat analisis beserta foto selfie yang tersimpan. Data profil tetap ada.</p>
        <button type="button" className="btn btn-danger mt-4" onClick={deleteAllData} disabled={deleting}>
          {deleting ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />} Hapus semua riwayat & foto
        </button>
      </section>
    </div>
  )
}
