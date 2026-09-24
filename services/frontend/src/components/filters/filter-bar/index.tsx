import type { ReactNode } from 'react'

export type FilterBarProps = {
  title?: string
  children: ReactNode
  /** Quantidade de filtros ativos; controla o botão de limpar e o contador. */
  activeCount?: number
  onClear?: () => void
  clearLabel?: string
}

/**
 * Moldura dos filtros de uma listagem. Não sabe quais filtros existem nem
 * guarda estado: recebe os controles como filhos.
 */
function FilterBar({ title = 'Filtros', children, activeCount = 0, onClear, clearLabel = 'Limpar filtros' }: FilterBarProps) {
  return (
    <section className="rounded-box border border-base-300 bg-base-200 p-5" aria-label={title}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-base-content/60">{title}</h2>
          {activeCount > 0 && <span className="badge badge-sm badge-neutral">{activeCount}</span>}
        </div>
        {onClear && activeCount > 0 && (
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClear}>
            {clearLabel}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  )
}

export default FilterBar
