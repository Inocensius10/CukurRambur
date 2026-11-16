import { useCallback, useEffect, useState } from 'react'
import { friendlyError, supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useToast } from './useToast'

/** Daftar id gaya favorit milik user + toggle dengan pembaruan optimistis. */
export function useFavorites() {
  const { user } = useAuth()
  const toast = useToast()
  const [ids, setIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let active = true
    supabase
      .from('favorites')
      .select('hairstyle_id')
      .eq('user_id', user.id)
      .then(({ data, error }) => {
        if (!active) return
        if (error) toast(friendlyError(error), 'error')
        else setIds(new Set((data ?? []).map((r) => r.hairstyle_id as string)))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user, toast])

  const toggle = useCallback(
    async (hairstyleId: string) => {
      if (!user) return
      const isFav = ids.has(hairstyleId)
      setIds((prev) => {
        const next = new Set(prev)
        if (isFav) next.delete(hairstyleId)
        else next.add(hairstyleId)
        return next
      })
      const { error } = isFav
        ? await supabase.from('favorites').delete().eq('user_id', user.id).eq('hairstyle_id', hairstyleId)
        : await supabase.from('favorites').upsert({ user_id: user.id, hairstyle_id: hairstyleId }, { ignoreDuplicates: true })
      if (error) {
        toast(friendlyError(error), 'error')
        setIds((prev) => {
          const next = new Set(prev)
          if (isFav) next.add(hairstyleId)
          else next.delete(hairstyleId)
          return next
        })
      } else {
        toast(isFav ? 'Dihapus dari favorit' : 'Disimpan ke favorit')
      }
    },
    [ids, user, toast],
  )

  return { ids, loading, toggle, isFavorite: (id: string) => ids.has(id) }
}
