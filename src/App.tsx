import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import ErrorBoundary from './components/ErrorBoundary'
import { GuestOnly, RequireAdmin, RequireAuth } from './components/guards'
import SetupScreen from './components/SetupScreen'
import { FullPageLoader } from './components/ui'
import { AuthProvider } from './hooks/useAuth'
import { ToastProvider } from './hooks/useToast'
import { isSupabaseConfigured } from './lib/supabase'
import ForgotPassword from './pages/ForgotPassword'
import Landing from './pages/Landing'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Register from './pages/Register'
import ResetPassword from './pages/ResetPassword'

// Halaman yang lebih berat dimuat saat dibutuhkan
const Onboarding = lazy(() => import('./pages/Onboarding'))
const Scan = lazy(() => import('./pages/Scan'))
const Result = lazy(() => import('./pages/Result'))
const History = lazy(() => import('./pages/History'))
const Favorites = lazy(() => import('./pages/Favorites'))
const Profile = lazy(() => import('./pages/Profile'))
const AdminLayout = lazy(() => import('./admin/AdminLayout'))
const AdminDashboard = lazy(() => import('./admin/AdminDashboard'))
const AdminUsers = lazy(() => import('./admin/AdminUsers'))
const AdminUserDetail = lazy(() => import('./admin/AdminUserDetail'))
const AdminAnalyses = lazy(() => import('./admin/AdminAnalyses'))
const AdminHairstyles = lazy(() => import('./admin/AdminHairstyles'))

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>{isSupabaseConfigured ? <AppRoutes /> : <SetupScreen />}</BrowserRouter>
    </ErrorBoundary>
  )
}

function AppRoutes() {
  return (
    <>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<FullPageLoader />}>
            <Routes>
              {/* Publik */}
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
              <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* User (wajib login) */}
              <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/scan" element={<Scan />} />
                <Route path="/result/:id" element={<Result />} />
                <Route path="/history" element={<History />} />
                <Route path="/favorites" element={<Favorites />} />
                <Route path="/profile" element={<Profile />} />

                {/* Admin (guard frontend + RLS database) */}
                <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
                  <Route index element={<AdminDashboard />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="users/:id" element={<AdminUserDetail />} />
                  <Route path="analyses" element={<AdminAnalyses />} />
                  <Route path="hairstyles" element={<AdminHairstyles />} />
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </>
  )
}
