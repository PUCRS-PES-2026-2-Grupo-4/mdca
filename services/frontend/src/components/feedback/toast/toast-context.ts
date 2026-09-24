import { createContext, use } from 'react'

export type ToastTone = 'success' | 'error' | 'info' | 'warning'

export type ToastItem = {
  id: number
  message: string
  tone: ToastTone
}

export type ToastContextValue = {
  showToast: (message: string, tone?: ToastTone) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)

/** Dispara mensagens curtas de confirmação. Precisa do `ToastProvider` acima. */
export function useToast(): ToastContextValue {
  const context = use(ToastContext)

  if (!context) {
    throw new Error('useToast precisa estar dentro de um ToastProvider.')
  }

  return context
}
