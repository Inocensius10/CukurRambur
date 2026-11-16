import { BarChart3, Images, ScanFace, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

const TABS = [
  { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/admin/users', label: 'Pengguna', icon: Users },
  { to: '/admin/analyses', label: 'Analisis', icon: ScanFace },
  { to: '/admin/hairstyles', label: 'Galeri', icon: Images },
]

export default function AdminLayout() {
  return (
    <div>
      <div className="mb-6 flex items-center gap-2 overflow-x-auto rounded-2xl border border-ink-700 bg-ink-850 p-1.5">
        <span className="badge mx-2 shrink-0 bg-gold-400 text-ink-900">ADMIN</span>
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                isActive ? 'bg-ink-700 text-gold-300' : 'text-ink-400 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4" /> {label}
          </NavLink>
        ))}
      </div>
      <Outlet />
    </div>
  )
}
