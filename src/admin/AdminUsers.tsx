import { ChevronRight, Download, Search, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorBox, FullPageLoader, PageHeader } from '../components/ui'
import { downloadCsv, toCsv } from '../lib/csv'
import { GENDER_LABEL, HAIR_TYPE_LABEL, OCCUPATIONS } from '../lib/constants'
import { formatDate } from '../lib/format'
import { friendlyError, supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

export default function AdminUsers() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [gender, setGender] = useState('')
  const [occupation, setOccupation] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [p, a] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(5000),
      supabase.from('analyses').select('user_id').limit(10000),
    ])
    if (p.error || a.error) setError(friendlyError(p.error ?? a.error))
    else {
      setProfiles((p.data ?? []) as Profile[])
      const c: Record<string, number> = {}
      ;(a.data ?? []).forEach((r) => (c[r.user_id as string] = (c[r.user_id as string] ?? 0) + 1))
      setCounts(c)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return profiles.filter((p) => {
      if (gender && p.gender !== gender) return false
      if (occupation) {
        const occ = p.occupation ?? ''
        if (occupation === 'Lainnya' ? !occ.startsWith('Lainnya') : occ !== occupation) return false
      }
      if (term && !`${p.full_name ?? ''} ${p.email ?? ''} ${p.phone ?? ''}`.toLowerCase().includes(term)) return false
      return true
    })
  }, [profiles, q, gender, occupation])

  const exportCsv = () => {
    const rows = filtered.map((p) => ({
      nama: p.full_name,
      email: p.email,
      umur: p.age,
      gender: p.gender ? GENDER_LABEL[p.gender] : '',
      pekerjaan: p.occupation,
      jenis_rambut: p.hair_type ? HAIR_TYPE_LABEL[p.hair_type] : '',
      ketebalan: p.hair_thickness,
      panjang: p.hair_length,
      gaya: (p.style_preferences ?? []).join('|'),
      whatsapp: p.phone,
      role: p.role,
      jumlah_analisis: counts[p.id] ?? 0,
      terdaftar: p.created_at,
    }))
    downloadCsv(`cukurai-pengguna-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows))
  }

  if (loading) return <FullPageLoader label="Memuat pengguna…" />
  if (error) return <ErrorBox message={error} onRetry={load} />

  return (
    <div>
      <PageHeader
        title="Pengguna"
        subtitle={`${filtered.length} dari ${profiles.length} pengguna`}
        action={
          <button className="btn btn-secondary btn-sm" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </button>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_180px_200px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input className="input pl-9" placeholder="Cari nama, email, atau nomor…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">Semua gender</option>
          <option value="male">Laki-laki</option>
          <option value="female">Perempuan</option>
        </select>
        <select className="input" value={occupation} onChange={(e) => setOccupation(e.target.value)}>
          <option value="">Semua pekerjaan</option>
          {OCCUPATIONS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Users} title="Tidak ada pengguna" description="Coba ubah kata kunci atau filter." />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table-base">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Gender</th>
                <th>Umur</th>
                <th>Pekerjaan</th>
                <th>Analisis</th>
                <th>Terdaftar</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-ink-800/50">
                  <td>
                    <Link to={`/admin/users/${p.id}`} className="block">
                      <span className="font-medium text-white">{p.full_name || '(belum diisi)'}</span>
                      {p.role === 'admin' && <span className="badge ml-2 bg-gold-400/15 text-gold-300">admin</span>}
                      <span className="block text-xs text-ink-400">{p.email}</span>
                    </Link>
                  </td>
                  <td>{p.gender ? GENDER_LABEL[p.gender] : '—'}</td>
                  <td className="tabular-nums">{p.age ?? '—'}</td>
                  <td className="max-w-[180px] truncate">{p.occupation ?? '—'}</td>
                  <td className="tabular-nums">{counts[p.id] ?? 0}</td>
                  <td className="whitespace-nowrap text-ink-400">{formatDate(p.created_at, false)}</td>
                  <td>
                    <Link to={`/admin/users/${p.id}`} className="text-ink-400 hover:text-gold-400" aria-label="Detail">
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
