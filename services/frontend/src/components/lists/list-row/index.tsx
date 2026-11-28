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
  /** Torna a linha clicável. As `actions` continuam com os próprios cliques. */
  onClick?: () => void
}

const toneClasses: Record<ListRowTone, string> = {
  default: 'text-base-content',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
}

/** Item de lista: ícone, título, metadados, valor e ações. */
function ListRow({ icon, title, meta, badge, value, valueTone = 'default', actions, muted = false, onClick }: ListRowProps) {
  return (
    <li
      className={`list-row items-center ${muted ? 'opacity-60' : ''} ${
        onClick ? 'relative cursor-pointer hover:bg-base-300 has-[:focus-visible]:bg-base-300' : ''
      }`}
    >
      {icon && <div className="text-xl">{icon}</div>}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {onClick ? (
            // O ::after do botão cobre a linha inteira: clicar em qualquer ponto dela abre,
            // e o teclado chega por um botão de verdade (Tab, Enter, Espaço).
            <button
              type="button"
              className="truncate text-left font-medium after:absolute after:inset-0 after:rounded-box focus-visible:outline-none"
              onClick={onClick}
            >
              {title}
            </button>
          ) : (
            <span className="truncate font-medium">{title}</span>
          )}
          {badge}
        </div>
        {meta && <div className="text-xs text-base-content/60">{meta}</div>}
      </div>
      {value && <div className={`tabular-nums font-semibold ${toneClasses[valueTone]}`}>{value}</div>}
      {/* Acima do ::after do título, para as ações não abrirem a linha. */}
      {actions && <div className={`flex items-center gap-1 ${onClick ? 'relative z-10' : ''}`}>{actions}</div>}
    </li>
  )
}

export default ListRow
