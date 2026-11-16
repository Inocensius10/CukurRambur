import { ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { EmptyState, ErrorBox, FullPageLoader } from './ui'

/** Wajib login. User yang belum onboarding selalu diarahkan ke /onboarding. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, profile, loading, profileError, refreshProfile, signOut } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (profileError || !profile) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorBox message={profileError ?? 'Profil tidak ditemukan.'} onRetry={() => void refreshProfile()} />
        <button className="btn btn-ghost mt-3 w-full" onClick={() => void signOut()}>
          Keluar
        </button>
      </div>
    )
  }
  if (!profile.onboarded && location.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

/** Wajib role admin (dicek juga oleh RLS di database). */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <EmptyState
          icon={ShieldAlert}
          title="Khusus Admin"
          description="Akun Anda tidak memiliki akses admin. Jalankan perintah SQL di README untuk menjadikan akun Anda admin, lalu muat ulang halaman."
          action={
            <Link to="/scan" className="btn btn-primary">
              Kembali
            </Link>
          }
        />
      </div>
    )
  }
  return <>{children}</>
}

/** Untuk halaman login/register: jika sudah login, langsung lanjut. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={profile && !profile.onboarded ? '/onboarding' : from || '/scan'} replace />
  }
  return <>{children}</>
}
