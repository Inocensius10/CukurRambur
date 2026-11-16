import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  error: Error | null
}

/** Menangkap error render agar halaman tidak pernah kosong. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Aplikasi error:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink-900 p-4">
        <div className="card w-full max-w-md space-y-4">
          <div className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="h-6 w-6" />
            <h1 className="text-3xl">Terjadi kesalahan</h1>
          </div>
          <p className="text-sm text-ink-300">Aplikasi mengalami error. Coba muat ulang halaman. Jika masih terjadi, kirimkan pesan di bawah ini ke pengembang.</p>
          <pre className="max-h-40 overflow-auto rounded-xl bg-ink-800 p-3 text-xs text-red-200">{this.state.error.message}</pre>
          <button className="btn btn-primary w-full" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" /> Muat ulang
          </button>
        </div>
      </div>
    )
  }
}
