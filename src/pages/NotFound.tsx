import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui'
import { SearchX } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="bg-barber flex min-h-dvh items-center justify-center p-4">
      <EmptyState
        icon={SearchX}
        title="Halaman tidak ditemukan"
        description="Alamat yang Anda buka tidak tersedia."
        action={
          <Link to="/" className="btn btn-primary">
            Ke beranda
          </Link>
        }
      />
    </div>
  )
}
