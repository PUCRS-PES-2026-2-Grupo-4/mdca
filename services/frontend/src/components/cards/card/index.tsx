import type { ReactNode } from 'react'

export type CardProps = {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  bordered?: boolean
  className?: string
}

function Card({ title, actions, children, bordered = true, className = '' }: CardProps) {
  return (
    <div className={`card bg-base-200 ${bordered ? 'border border-base-300' : ''} ${className}`}>
      <div className="card-body">
        {(title || actions) && (
          <div className="flex items-center justify-between gap-4">
            {title && <h2 className="card-title">{title}</h2>}
            {actions && <div className="flex items-center gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

export default Card
