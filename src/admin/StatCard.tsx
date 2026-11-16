import type { ComponentType, ReactNode } from 'react'

export default function StatCard({ label, value, hint, icon: Icon }: { label: string; value: ReactNode; hint?: string; icon: ComponentType<{ className?: string }> }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider text-ink-400">{label}</span>
        <Icon className="h-4 w-4 text-gold-400" />
      </div>
      <div className="mt-2 font-display text-4xl leading-none text-white">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-400">{hint}</div>}
    </div>
  )
}
