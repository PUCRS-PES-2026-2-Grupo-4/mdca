import type { ReactNode } from 'react'
import Button from '../../buttons/button/index.tsx'

export type ErrorStateProps = {
  title?: string
  /** O que deu errado, em texto para quem está usando. */
  message: ReactNode
  /** Com ele, aparece o botão de tentar de novo. */
  onRetry?: () => void
  retryLabel?: string
  /** Mostra o botão em carregamento enquanto a nova tentativa está em andamento. */
  retrying?: boolean
  className?: string
}

/** Bloco para o lugar de um conteúdo que não pôde ser carregado. */
function ErrorState({
  title = 'Não foi possível carregar',
  message,
  onRetry,
  retryLabel = 'Tentar de novo',
  retrying = false,
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-2 rounded-box border border-dashed border-error/40 bg-base-200 px-6 py-10 text-center ${className}`}
    >
      <p className="font-medium text-error">{title}</p>
      <p className="max-w-prose text-sm text-base-content/70">{message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" className="mt-2" loading={retrying} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  )
}

export default ErrorState
