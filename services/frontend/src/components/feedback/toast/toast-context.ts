import { createContext, use } from 'react'

export type ToastTone = 'success' | 'error' | 'info' | 'warning'

export type ToastItem = {
  id: number
  message: string
  tone: ToastTone
}

export type ToastOptions = {
  /**
   * Tempo até sumir, em milissegundos. Sem ele: 3 s para sucesso e informação; para aviso
   * e erro, cresce com o tamanho do texto (de 6 a 15 s).
   */
  duration?: number
}

export type ToastContextValue = {
  showToast: (message: string, tone?: ToastTone, options?: ToastOptions) => void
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
