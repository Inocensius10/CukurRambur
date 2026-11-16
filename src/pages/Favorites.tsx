import { Heart } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import HairstyleCard from '../components/HairstyleCard'
import { EmptyState, ErrorBox, FullPageLoader, PageHeader } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { friendlyError, supabase } from '../lib/supabase'
import type { Hairstyle } from '../lib/types'

export default function Favorites() {
  const { user } = useAuth()
  const toast = useToast()
  const [items, setItems] = useState<Hairstyle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    const { data, error } = await supabase
      .from('favorites')
      .select('created_at, hairstyles(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    if (error) setError(friendlyError(error))
    else {
      const list = (data ?? [])
        .map((r) => (r as unknown as { hairstyles: Hairstyle | null }).hairstyles)
        .filter((h): h is Hairstyle => Boolean(h))
      setItems(list)
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  const remove = async (id: string) => {
    if (!user) return
    const prev = items
    setItems((i) => i.filter((h) => h.id !== id))
    const { error } = await supabase.from('favorites').delete().eq('user_id', user.id).eq('hairstyle_id', id)
    if (error) {
      setItems(prev)
      toast(friendlyError(error), 'error')
    } else toast('Dihapus dari favorit')
  }

  if (loading) return <FullPageLoader label="Memuat favorit…" />

  return (
    <div>
      <PageHeader title="Gaya Favorit" subtitle={items.length ? `${items.length} gaya disimpan` : undefined} />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Belum ada favorit"
          description="Ketuk ikon hati pada kartu referensi untuk menyimpannya di sini."
          action={
            <Link to="/history" className="btn btn-primary">
              Lihat hasil analisis
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((h) => (
            <HairstyleCard key={h.id} hairstyle={h} variant="plain" isFavorite onToggleFavorite={() => remove(h.id)} />
          ))}
        </div>
      )}
    </div>
  )
}
