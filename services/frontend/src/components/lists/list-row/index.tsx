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
  /** O `onClick` abre um diálogo (anunciado com `aria-haspopup`). */
  opensDialog?: boolean
}

const toneClasses: Record<ListRowTone, string> = {
  default: 'text-base-content',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
}

/** Item de lista: ícone, título, metadados, valor e ações. */
function ListRow({
  icon,
  title,
  meta,
  badge,
  value,
  valueTone = 'default',
  actions,
  muted = false,
  onClick,
  opensDialog = false,
}: ListRowProps) {
  return (
    <li
      className={`list-row items-center ${muted ? 'opacity-60' : ''} ${
        // Só o foco no título destaca a linha; o foco numa ação fica na própria ação.
        onClick ? 'relative cursor-pointer hover:bg-base-300 has-[[data-list-row-title]:focus-visible]:bg-base-300' : ''
      }`}
    >
      {icon && <div className="text-xl">{icon}</div>}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {onClick ? (
            // O ::after do botão cobre a linha inteira: clicar em qualquer ponto dela abre,
            // e o teclado chega por um botão de verdade (Tab, Enter, Espaço). O anel de foco
            // fica no ::after, em volta da linha toda, e não só no texto do título.
            <button
              type="button"
              data-list-row-title=""
              aria-haspopup={opensDialog ? 'dialog' : undefined}
              className="truncate text-left font-medium after:absolute after:inset-0 after:rounded-box focus-visible:outline-hidden focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-current"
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
