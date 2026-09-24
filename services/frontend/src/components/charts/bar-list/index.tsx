import type { ReactNode } from 'react'

export type BarListColor = 'neutral' | 'primary' | 'secondary' | 'success' | 'warning' | 'error'

export type BarListItem = {
  id: string
  label: ReactNode
  value: number
  /** Valor já formatado; sem ele, mostra `value` cru. */
  valueLabel?: ReactNode
  /** Texto menor ao lado do valor (ex.: "34%"). */
  hint?: ReactNode
}

export type BarListProps = {
  items: BarListItem[]
  color?: BarListColor
  emptyMessage?: string
  /** Torna cada item clicável. */
  onItemClick?: (id: string) => void
  footer?: ReactNode
  ariaLabel?: string
}

const colorClasses: Record<BarListColor, string> = {
  neutral: 'progress-neutral',
  primary: 'progress-primary',
  secondary: 'progress-secondary',
  success: 'progress-success',
  warning: 'progress-warning',
  error: 'progress-error',
}

/**
 * Ranking em barras horizontais. A largura de cada barra é relativa ao maior
 * valor da lista; a ordem é a de `items` — quem usa ordena.
 */
function BarList({
  items,
  color = 'secondary',
  emptyMessage = 'Sem dados.',
  onItemClick,
  footer,
  ariaLabel,
}: BarListProps) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-base-content/60">{emptyMessage}</p>
  }

  const maior = Math.max(...items.map((item) => item.value), 0)

  return (
    <div className="space-y-3">
      <ul className="space-y-1" aria-label={ariaLabel}>
        {items.map((item) => {
          const conteudo = (
            <>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate">{item.label}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold">{item.valueLabel ?? item.value}</span>
                  {item.hint && <span className="ml-2 text-xs text-base-content/60">{item.hint}</span>}
                </span>
              </div>
              <progress
                className={`progress h-1.5 w-full ${colorClasses[color]}`}
                value={item.value}
                max={maior || 1}
                aria-hidden="true"
              />
            </>
          )

          return (
            <li key={item.id}>
              {onItemClick ? (
                <button
                  type="button"
                  className="w-full space-y-1.5 rounded-box px-2 py-2 text-left hover:bg-base-300 focus-visible:bg-base-300 focus-visible:outline-none"
                  onClick={() => onItemClick(item.id)}
                >
                  {conteudo}
                </button>
              ) : (
                <div className="space-y-1.5 px-2 py-2">{conteudo}</div>
              )}
            </li>
          )
        })}
      </ul>
      {footer && <div className="border-t border-base-300 px-2 pt-3 text-sm">{footer}</div>}
    </div>
  )
}

export default BarList
