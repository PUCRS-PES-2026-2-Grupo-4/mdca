import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { criarFilaDeToasts, DURACAO_CURTA } from './fila-de-toasts.ts'
import { ToastContext, type ToastContextValue, type ToastItem, type ToastTone } from './toast-context.ts'

export type ToastProviderProps = {
  children: ReactNode
  /**
   * Tempo até sumir, em milissegundos, das mensagens de sucesso e informação. Aviso e erro
   * ficam mais, conforme o tamanho do texto (veja `duracaoPadrao`).
   */
  duration?: number
}

const toneClasses: Record<ToastTone, string> = {
  success: 'alert-success',
  error: 'alert-error',
  info: 'alert-info',
  warning: 'alert-warning',
}

/**
 * Fila de toasts da aplicação, posicionada pelo `toast` do daisyUI. Cada toast tem um botão
 * de fechar, e o relógio para enquanto o ponteiro está em cima dele ou o foco está nele.
 */
function ToastProvider({ children, duration = DURACAO_CURTA }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [fila] = useState(() => criarFilaDeToasts(setToasts, duration))

  useEffect(() => () => fila.descartar(), [fila])

  const contexto = useMemo<ToastContextValue>(
    () => ({ showToast: (message, tone, options) => void fila.mostrar(message, tone, options) }),
    [fila],
  )

  return (
    <ToastContext value={contexto}>
      {children}
      <div className="toast toast-end z-50" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`alert ${toneClasses[toast.tone]} max-w-md`}
            onMouseEnter={() => fila.pausar(toast.id, 'ponteiro')}
            onMouseLeave={() => fila.retomar(toast.id, 'ponteiro')}
            onFocus={() => fila.pausar(toast.id, 'foco')}
            onBlur={() => fila.retomar(toast.id, 'foco')}
          >
            {/* Nome de arquivo comprido, sem espaço, quebra em vez de vazar do toast. */}
            <span className="wrap-anywhere">{toast.message}</span>
            <button
              type="button"
              className="btn btn-circle btn-ghost btn-xs"
              aria-label="Fechar aviso"
              onClick={() => fila.fechar(toast.id)}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}

export default ToastProvider
