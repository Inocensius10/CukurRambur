/* eslint-disable react-refresh/only-export-components -- file ini sengaja mengekspor komponen bersama helper/hook-nya */
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type ToastType = 'success' | 'error' | 'info'
interface Toast {
  id: number
  type: ToastType
  message: string
}

const ToastContext = createContext<(message: string, type?: ToastType) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((message: string, type: ToastType = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, type, message }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3500)
  }, [])
  const icon = { success: CheckCircle2, error: XCircle, info: Info }
  const color = { success: 'text-emerald-400', error: 'text-red-400', info: 'text-gold-400' }
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => {
          const Icon = icon[t.type]
          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex max-w-md animate-fade-up items-start gap-2.5 rounded-xl border border-ink-600 bg-ink-800/95 px-4 py-3 text-sm shadow-2xl backdrop-blur"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color[t.type]}`} />
              <span>{t.message}</span>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
