import { Camera, Heart, History, LayoutDashboard, LogOut, UserRound } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Logo } from './ui'

const NAV = [
  { to: '/scan', label: 'Scan', icon: Camera },
  { to: '/history', label: 'Riwayat', icon: History },
  { to: '/favorites', label: 'Favorit', icon: Heart },
  { to: '/profile', label: 'Profil', icon: UserRound },
]

export default function AppLayout() {
  const { profile, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const items = isAdmin ? [...NAV, { to: '/admin', label: 'Admin', icon: LayoutDashboard }] : NAV
  const onboarded = profile?.onboarded

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="bg-barber min-h-dvh pb-24 md:pb-10">
      <header className="sticky top-0 z-40 border-b border-ink-800 bg-ink-900/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Logo to={onboarded ? '/scan' : '/'} />
          {onboarded && (
            <nav className="hidden items-center gap-1 md:flex">
              {items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive ? 'bg-gold-400/15 text-gold-300' : 'text-ink-300 hover:bg-ink-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" /> {label}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="flex items-center gap-2">
            <span className="hidden max-w-[140px] truncate text-sm text-ink-400 sm:block">{profile?.full_name || profile?.email}</span>
            <button onClick={handleSignOut} className="btn btn-ghost btn-sm" title="Keluar">
              <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>

      {onboarded && (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-700 bg-ink-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          <div className={`mx-auto grid max-w-md ${items.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
            {items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${isActive ? 'text-gold-400' : 'text-ink-400'}`
                }
              >
                <Icon className="h-5 w-5" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
