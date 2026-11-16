import type { ReactNode } from 'react'
import { Logo } from '../components/ui'

export default function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="bg-barber flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-8">
        <Logo size="lg" />
      </div>
      <div className="card w-full max-w-sm animate-fade-up">
        <h1 className="text-4xl text-white">{title}</h1>
        {subtitle && <p className="mb-5 mt-1 text-sm text-ink-400">{subtitle}</p>}
        {children}
      </div>
      {footer && <div className="mt-5 text-sm text-ink-400">{footer}</div>}
    </div>
  )
}
