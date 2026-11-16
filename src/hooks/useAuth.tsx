/* eslint-disable react-refresh/only-export-components -- file ini sengaja mengekspor komponen bersama helper/hook-nya */
import type { Session, User } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { friendlyError, isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  /** true selama sesi awal / profil sedang dimuat */
  loading: boolean
  profileError: string | null
  isAdmin: boolean
  refreshProfile: () => Promise<Profile | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function fetchOrCreateProfile(user: User): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
  if (error) throw error
  if (data) return data as Profile
  // Profil belum ada (mis. user dibuat sebelum trigger dipasang) → buat sekarang.
  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({ id: user.id, email: user.email })
    .select('*')
    .single()
  if (insertError) throw insertError
  return created as Profile
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionReady, setSessionReady] = useState(!isSupabaseConfigured)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const user = session?.user ?? null
  const userId = user?.id ?? null
  const requestRef = useRef(0)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session)
      })
      .finally(() => active && setSessionReady(true))
    // Callback onAuthStateChange tidak boleh memanggil supabase secara langsung
    // (bisa deadlock), jadi di sini hanya menyimpan session.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setSessionReady(true)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const loadProfile = useCallback(async (): Promise<Profile | null> => {
    if (!user) {
      setProfile(null)
      return null
    }
    const req = ++requestRef.current
    setProfileError(null)
    try {
      const p = await fetchOrCreateProfile(user)
      if (req === requestRef.current) setProfile(p)
      return p
    } catch (err) {
      if (req === requestRef.current) setProfileError(friendlyError(err))
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setProfileError(null)
      return
    }
    void loadProfile()
  }, [userId, loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      loading: !sessionReady || (Boolean(userId) && (!profile || profile.id !== userId) && !profileError),
      profileError,
      isAdmin: profile?.role === 'admin',
      refreshProfile: loadProfile,
      signOut,
    }),
    [session, user, profile, sessionReady, userId, profileError, loadProfile, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>')
  return ctx
}
