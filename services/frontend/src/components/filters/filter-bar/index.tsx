import type { ReactNode } from 'react'

export type FilterBarProps = {
  /** Controles da barra: busca, menus de filtro, botões. */
  children: ReactNode
  /** Filtros ativos, normalmente `FilterChip`. Some quando não há nenhum. */
  chips?: ReactNode
  activeCount?: number
  onClear?: () => void
  clearLabel?: string
  activeLabel?: string
}

/**
 * Barra de filtros de uma listagem: uma linha de controles e, abaixo, os
 * filtros ativos. Não guarda estado nem conhece a URL.
 */
function FilterBar({
  children,
  chips,
  activeCount = 0,
  onClear,
  clearLabel = 'Limpar',
  activeLabel = 'Ativos',
}: FilterBarProps) {
  return (
    <section className="rounded-box border border-base-300 bg-base-200 px-4 py-3" aria-label="Filtros">
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {onClear && activeCount > 0 && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClear}>
            {clearLabel}
          </button>
        )}
      </div>

      {activeCount > 0 && chips && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-base-300 pt-3">
          <span className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-base-content/40">
            {activeLabel}
          </span>
          {chips}
        </div>
      )}
    </section>
  )
}

export default FilterBar
