import { Fragment, type KeyboardEvent, type ReactNode } from 'react'

export type ColumnAlign = 'left' | 'center' | 'right'
export type SortDirection = 'asc' | 'desc'

export type DataTableColumn<T> = {
  /** Chave lida em `row` quando não há `render` (ex.: `row[key]`). */
  key: string
  header: ReactNode
  align?: ColumnAlign
  /** Largura fixa opcional da coluna, ex.: `'160px'`. */
  width?: string
  /** Marca a coluna como ordenável; a ordenação em si é feita por quem usa. */
  sortable?: boolean
  render?: (row: T, rowIndex: number) => ReactNode
}

export type DataTableSort = {
  key: string
  direction: SortDirection
}

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  rows: T[]
  /** Chave de linha para `key` do React. Padrão: índice da linha. */
  getRowId?: (row: T, index: number) => string | number
  onRowClick?: (row: T, index: number) => void
  /**
   * Conteúdo de uma linha extra logo abaixo da linha, ocupando todas as colunas. Quem usa
   * decide quais linhas estão abertas: devolver `null` deixa a linha fechada.
   */
  renderExpandedRow?: (row: T, index: number) => ReactNode
  /** Estado de ordenação atual, controlado por quem usa a tabela. */
  sort?: DataTableSort
  /**
   * Disparado ao clicar num cabeçalho ordenável. A tabela não ordena as
   * `rows` sozinha — quem usa decide como reordenar (local ou via API).
   */
  onSortChange?: (sort: DataTableSort) => void
  loading?: boolean
  skeletonRows?: number
  emptyMessage?: string
  emptyAction?: ReactNode
  zebra?: boolean
  pinHeader?: boolean
  className?: string
}

const alignClasses: Record<ColumnAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

function getCellValue<T>(row: T, key: string): ReactNode {
  const value = (row as Record<string, unknown>)[key]
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'number') return value
  return String(value)
}

/**
 * Tabela genérica: não sabe o que está listando. Colunas e células vêm de
 * `columns`/`render`, ordenação é só um sinal (`onSortChange`) para quem usa
 * decidir a regra, e não há chamada a `api/` nem leitura de rota aqui.
 *
 * Estados de carregando e vazio já embutidos; rola na horizontal em telas
 * estreitas via `overflow-x-auto` no container.
 */
function DataTable<T>({
  columns,
  rows,
  getRowId,
  onRowClick,
  renderExpandedRow,
  sort,
  onSortChange,
  loading = false,
  skeletonRows = 5,
  emptyMessage = 'Nenhum registro encontrado.',
  emptyAction,
  zebra = true,
  pinHeader = false,
  className = '',
}: DataTableProps<T>) {
  const columnCount = columns.length || 1

  const handleSortClick = (column: DataTableColumn<T>) => {
    if (!column.sortable || !onSortChange) return
    const isSameColumn = sort?.key === column.key
    const nextDirection: SortDirection = isSameColumn && sort?.direction === 'asc' ? 'desc' : 'asc'
    onSortChange({ key: column.key, direction: nextDirection })
  }

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: T, index: number) => {
    if (!onRowClick) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onRowClick(row, index)
    }
  }

  return (
    <div className={`w-full overflow-x-auto ${className}`}>
      <table className={`table ${zebra ? 'table-zebra' : ''} ${pinHeader ? 'table-pin-rows' : ''}`}>
        <thead>
          <tr>
            {columns.map((column) => {
              const isSorted = sort?.key === column.key
              const ariaSort = isSorted ? (sort?.direction === 'asc' ? 'ascending' : 'descending') : 'none'

              return (
                <th
                  key={column.key}
                  scope="col"
                  style={column.width ? { width: column.width } : undefined}
                  className={alignClasses[column.align ?? 'left']}
                  aria-sort={column.sortable ? ariaSort : undefined}
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-semibold"
                      onClick={() => handleSortClick(column)}
                    >
                      {column.header}
                      <span aria-hidden="true" className="text-xs opacity-60">
                        {isSorted ? (sort?.direction === 'asc' ? '▲' : '▼') : '↕'}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: skeletonRows }).map((_, rowIndex) => (
              <tr key={`skeleton-${rowIndex}`}>
                {columns.map((column) => (
                  <td key={column.key} className={alignClasses[column.align ?? 'left']}>
                    <span className="skeleton block h-4 w-full max-w-40" />
                  </td>
                ))}
              </tr>
            ))}

          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={columnCount} className="py-10 text-center text-base-content/60">
                <div className="flex flex-col items-center gap-3">
                  <span>{emptyMessage}</span>
                  {emptyAction}
                </div>
              </td>
            </tr>
          )}

          {!loading &&
            rows.map((row, rowIndex) => {
              const rowId = getRowId ? getRowId(row, rowIndex) : rowIndex
              const clickable = Boolean(onRowClick)
              const expanded = renderExpandedRow?.(row, rowIndex)

              return (
                <Fragment key={rowId}>
                  <tr
                    className={clickable ? 'cursor-pointer hover:bg-base-200 focus:bg-base-200 focus:outline-none' : ''}
                    onClick={clickable ? () => onRowClick?.(row, rowIndex) : undefined}
                    onKeyDown={clickable ? (event) => handleRowKeyDown(event, row, rowIndex) : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    role={clickable ? 'button' : undefined}
                  >
                    {columns.map((column) => (
                      <td key={column.key} className={alignClasses[column.align ?? 'left']}>
                        {column.render ? column.render(row, rowIndex) : getCellValue(row, column.key)}
                      </td>
                    ))}
                  </tr>
                  {expanded != null && expanded !== false && (
                    <tr>
                      <td colSpan={columnCount} className="bg-base-200/60 p-0">
                        {expanded}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
        </tbody>
      </table>
    </div>
  )
}

export default DataTable
