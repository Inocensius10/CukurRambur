import { useEffect, useState } from 'react'
import { getSelfieSignedUrl } from '../lib/supabase'

/** Signed URL (berlaku 1 jam) untuk foto selfie di bucket private. */
export function useSignedUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(path))
  useEffect(() => {
    let active = true
    if (!path) {
      setUrl(null)
      setLoading(false)
      return
    }
    setLoading(true)
    getSelfieSignedUrl(path).then((u) => {
      if (active) {
        setUrl(u)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [path])
  return { url, loading }
}
