import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ToastContext, type ToastItem, type ToastTone } from './toast-context.ts'

export type ToastProviderProps = {
  children: ReactNode
  /** Tempo até a mensagem sumir sozinha, em milissegundos. */
  duration?: number
}

const toneClasses: Record<ToastTone, string> = {
  success: 'alert-success',
  error: 'alert-error',
  info: 'alert-info',
  warning: 'alert-warning',
}

/** Fila de toasts da aplicação, posicionada pelo `toast` do daisyUI. */
function ToastProvider({ children, duration = 3000 }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const proximoId = useRef(1)
  const timers = useRef<number[]>([])

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = proximoId.current++
      setToasts((atuais) => [...atuais, { id, message, tone }])

      const timer = window.setTimeout(() => {
        setToasts((atuais) => atuais.filter((toast) => toast.id !== id))
      }, duration)
      timers.current.push(timer)
    },
    [duration],
  )

  useEffect(() => {
    const pendentes = timers.current
    return () => pendentes.forEach(window.clearTimeout)
  }, [])

  return (
    <ToastContext value={{ showToast }}>
      {children}
      <div className="toast toast-end z-50" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`alert ${toneClasses[toast.tone]}`}>
            {/* Nome de arquivo comprido, sem espaço, quebra em vez de vazar do toast. */}
            <span className="wrap-anywhere">{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}

export default ToastProvider
