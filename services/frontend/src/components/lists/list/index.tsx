import type { ReactNode } from 'react'

export type ListProps = {
  children: ReactNode
  /** Rótulo acessível da lista, quando ela não tem um cabeçalho visível. */
  ariaLabel?: string
  className?: string
}

/** Moldura de lista do daisyUI. Use com `ListRow` como filho. */
function List({ children, ariaLabel, className = '' }: ListProps) {
  return (
    <ul className={`list rounded-box border border-base-300 bg-base-200 ${className}`} aria-label={ariaLabel}>
      {children}
    </ul>
  )
}

export default List
