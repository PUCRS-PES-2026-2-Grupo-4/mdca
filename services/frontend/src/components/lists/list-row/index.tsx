import type { ReactNode } from 'react'

export type ListRowTone = 'default' | 'success' | 'warning' | 'error'

export type ListRowProps = {
  icon?: ReactNode
  title: ReactNode
  meta?: ReactNode
  badge?: ReactNode
  value?: ReactNode
  valueTone?: ListRowTone
  actions?: ReactNode
  muted?: boolean
}

const toneClasses: Record<ListRowTone, string> = {
  default: 'text-base-content',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
}

/** Item de lista: ícone, título, metadados, valor e ações. */
function ListRow({ icon, title, meta, badge, value, valueTone = 'default', actions, muted = false }: ListRowProps) {
  return (
    <li className={`list-row items-center ${muted ? 'opacity-60' : ''}`}>
      {icon && <div className="text-xl">{icon}</div>}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium">{title}</span>
          {badge}
        </div>
        {meta && <div className="text-xs text-base-content/60">{meta}</div>}
      </div>
      {value && <div className={`tabular-nums font-semibold ${toneClasses[valueTone]}`}>{value}</div>}
      {actions && <div className="flex items-center gap-1">{actions}</div>}
    </li>
  )
}

export default ListRow
