import { AlertTriangle, Loader2, RefreshCw, Scissors } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return <Loader2 className={`animate-spin text-gold-400 ${className}`} aria-label="Memuat" />
}

export function FullPageLoader({ label = 'Memuat…' }: { label?: string }) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 text-ink-300">
      <Spinner className="h-8 w-8" />
      <p className="text-sm">{label}</p>
    </div>
  )
}

export function ErrorBox({ message, onRetry, className = '' }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={`flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200 ${className}`}>
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
      <div className="flex-1">
        <p>{message}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn btn-sm btn-secondary mt-3">
            <RefreshCw className="h-3.5 w-3.5" /> Coba lagi
          </button>
        )}
      </div>
    </div>
  )
}

export function EmptyState({
  icon: Icon = Scissors,
  title,
  description,
  action,
}: {
  icon?: ComponentType<{ className?: string }>
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-600 px-6 py-14 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gold-400/10">
        <Icon className="h-7 w-7 text-gold-400" />
      </div>
      <h3 className="text-2xl text-white">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-400">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Logo({ to = '/', size = 'md' }: { to?: string; size?: 'md' | 'lg' }) {
  return (
    <Link to={to} className="flex items-center gap-2" aria-label="CukurAI beranda">
      <span className={`grid place-items-center rounded-xl bg-gold-400 text-ink-900 ${size === 'lg' ? 'h-11 w-11' : 'h-8 w-8'}`}>
        <Scissors className={size === 'lg' ? 'h-6 w-6' : 'h-4.5 w-4.5'} strokeWidth={2.5} />
      </span>
      <span className={`font-display tracking-wider text-white ${size === 'lg' ? 'text-4xl' : 'text-2xl'}`}>
        Cukur<span className="text-gold-400">AI</span>
      </span>
    </Link>
  )
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-4xl text-white sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Field({ label, error, hint, children, required }: { label: string; error?: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <div>
      <span className="label">
        {label} {required && <span className="text-gold-400">*</span>}
      </span>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  )
}

/** Tombol pilihan (radio / checkbox) berbentuk chip. */
export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
  multiple = false,
  columns = 2,
}: {
  options: Array<{ value: T; label: string }>
  value: T | T[] | null
  onChange: (v: T | T[]) => void
  multiple?: boolean
  columns?: 2 | 3 | 4
}) {
  const selected = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  const cols = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[columns]
  return (
    <div className={`grid gap-2 ${cols}`} role={multiple ? 'group' : 'radiogroup'}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          role={multiple ? 'checkbox' : 'radio'}
          aria-checked={selected(o.value)}
          className={`chip ${selected(o.value) ? 'chip-active' : ''}`}
          onClick={() => {
            if (multiple) {
              const arr = Array.isArray(value) ? value : []
              onChange(arr.includes(o.value) ? arr.filter((x) => x !== o.value) : [...arr, o.value])
            } else onChange(o.value)
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
