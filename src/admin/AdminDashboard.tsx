import { Activity, Gauge, ScanFace, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import LevelBadge from '../components/LevelBadge'
import { EmptyState, ErrorBox, FullPageLoader, PageHeader } from '../components/ui'
import { FACE_SHAPE_COLOR, FACE_SHAPE_LABEL, FACE_SHAPES, GENDER_LABEL, OCCUPATIONS } from '../lib/constants'
import { formatDate } from '../lib/format'
import { friendlyError, supabase } from '../lib/supabase'
import type { Analysis, FaceShape, Profile } from '../lib/types'
import StatCard from './StatCard'

type P = Pick<Profile, 'id' | 'full_name' | 'email' | 'gender' | 'occupation' | 'created_at' | 'onboarded'>
type A = Pick<Analysis, 'id' | 'user_id' | 'face_shape' | 'face_score' | 'level' | 'created_at'>

const tooltipStyle = { background: '#1a1a1a', border: '1px solid #3a3a3a', borderRadius: 12, color: '#fff' }
const occupationCategory = (o: string | null) => (!o ? 'Belum diisi' : o.startsWith('Lainnya') ? 'Lainnya' : o)

export default function AdminDashboard() {
  const [profiles, setProfiles] = useState<P[]>([])
  const [analyses, setAnalyses] = useState<A[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [p, a] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, gender, occupation, created_at, onboarded').limit(5000),
      supabase.from('analyses').select('id, user_id, face_shape, face_score, level, created_at').order('created_at', { ascending: false }).limit(5000),
    ])
    if (p.error || a.error) setError(friendlyError(p.error ?? a.error))
    else {
      setProfiles((p.data ?? []) as P[])
      setAnalyses((a.data ?? []) as A[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => {
    const byShape = FACE_SHAPES.map((s) => ({ key: s, name: FACE_SHAPE_LABEL[s], value: analyses.filter((a) => a.face_shape === s).length }))
    const avg = analyses.length ? Math.round(analyses.reduce((s, a) => s + (a.face_score ?? 0), 0) / analyses.length) : 0
    const genders = [
      { name: GENDER_LABEL.male, value: profiles.filter((p) => p.gender === 'male').length, color: '#5aa9e6' },
      { name: GENDER_LABEL.female, value: profiles.filter((p) => p.gender === 'female').length, color: '#e86fb4' },
      { name: 'Belum diisi', value: profiles.filter((p) => !p.gender).length, color: '#3a3a3a' },
    ].filter((g) => g.value > 0)
    const occCounts = new Map<string, number>()
    profiles.forEach((p) => {
      const k = occupationCategory(p.occupation)
      occCounts.set(k, (occCounts.get(k) ?? 0) + 1)
    })
    const occupations = [...OCCUPATIONS, 'Belum diisi']
      .map((o) => ({ name: o, value: occCounts.get(o) ?? 0 }))
      .filter((o) => o.value > 0)
      .sort((a, b) => b.value - a.value)
    const weekAgo = Date.now() - 7 * 864e5
    const lastWeek = analyses.filter((a) => new Date(a.created_at).getTime() >= weekAgo).length
    const levels = (['S', 'A', 'B', 'C'] as const).map((l) => ({ name: l, value: analyses.filter((a) => a.level === l).length }))
    return { byShape, avg, genders, occupations, lastWeek, levels }
  }, [profiles, analyses])

  const nameById = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name || p.email || '—'])), [profiles])

  if (loading) return <FullPageLoader label="Memuat statistik…" />
  if (error) return <ErrorBox message={error} onRetry={load} />

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle="Ringkasan pengguna & hasil analisis" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Pengguna" value={profiles.length} hint={`${profiles.filter((p) => p.onboarded).length} sudah onboarding`} icon={Users} />
        <StatCard label="Total Analisis" value={analyses.length} icon={ScanFace} />
        <StatCard label="Rata-rata Skor" value={analyses.length ? stats.avg : '—'} icon={Gauge} />
        <StatCard label="7 Hari Terakhir" value={stats.lastWeek} hint="analisis baru" icon={Activity} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-2xl text-white">Distribusi Bentuk Wajah</h2>
          {analyses.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-400">Belum ada data analisis.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byShape} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" vertical={false} />
                  <XAxis dataKey="name" stroke="#8a8a8a" fontSize={12} tickLine={false} />
                  <YAxis stroke="#8a8a8a" fontSize={12} allowDecimals={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#ffffff08' }} />
                  <Bar dataKey="value" name="Jumlah" radius={[6, 6, 0, 0]}>
                    {stats.byShape.map((d) => (
                      <Cell key={d.key} fill={FACE_SHAPE_COLOR[d.key as FaceShape]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 text-2xl text-white">Distribusi Level</h2>
          <div className="grid grid-cols-4 gap-3">
            {stats.levels.map((l) => (
              <div key={l.name} className="flex flex-col items-center gap-2 rounded-xl bg-ink-800 p-3">
                <LevelBadge level={l.name} size="sm" />
                <span className="font-display text-3xl text-white">{l.value}</span>
                <span className="text-[11px] text-ink-400">{analyses.length ? Math.round((l.value / analyses.length) * 100) : 0}%</span>
              </div>
            ))}
          </div>
          <h3 className="mb-2 mt-5 text-xl text-white">Gender</h3>
          {stats.genders.length === 0 ? (
            <p className="text-sm text-ink-400">Belum ada data.</p>
          ) : (
            <div className="flex items-center gap-4">
              <div className="h-32 w-32">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={stats.genders} dataKey="value" nameKey="name" innerRadius={34} outerRadius={60} stroke="none">
                      {stats.genders.map((g) => (
                        <Cell key={g.name} fill={g.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#fff' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1 text-sm">
                {stats.genders.map((g) => (
                  <li key={g.name} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: g.color }} />
                    {g.name}: <b>{g.value}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <h2 className="mb-3 text-2xl text-white">Pekerjaan</h2>
        {stats.occupations.length === 0 ? (
          <p className="text-sm text-ink-400">Belum ada data.</p>
        ) : (
          <div style={{ height: Math.max(160, stats.occupations.length * 36) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.occupations} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" horizontal={false} />
                <XAxis type="number" stroke="#8a8a8a" fontSize={12} allowDecimals={false} />
                <YAxis type="category" dataKey="name" stroke="#8a8a8a" fontSize={12} width={110} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#ffffff08' }} />
                <Bar dataKey="value" name="Pengguna" fill="#e0a83e" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl text-white">Analisis Terbaru</h2>
          <Link to="/admin/analyses" className="text-sm text-gold-400 hover:underline">
            Lihat semua
          </Link>
        </div>
        {analyses.length === 0 ? (
          <EmptyState title="Belum ada analisis" />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Pengguna</th>
                  <th>Bentuk</th>
                  <th>Skor</th>
                  <th>Level</th>
                  <th>Tanggal</th>
                </tr>
              </thead>
              <tbody>
                {analyses.slice(0, 8).map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link to={`/admin/users/${a.user_id}`} className="hover:text-gold-300">
                        {nameById.get(a.user_id) ?? '—'}
                      </Link>
                    </td>
                    <td>{FACE_SHAPE_LABEL[a.face_shape]}</td>
                    <td className="tabular-nums">{a.face_score}</td>
                    <td>
                      <LevelBadge level={a.level} size="sm" />
                    </td>
                    <td className="whitespace-nowrap text-ink-400">{formatDate(a.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
