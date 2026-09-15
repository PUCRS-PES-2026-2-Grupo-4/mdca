import type { ReactNode } from 'react'

type CardProps = {
  children: ReactNode
  className?: string
}

function Card({ children, className = '' }: CardProps) {
  return (
    <div className={`card border border-base-content/10 bg-base-200 shadow-xl ${className}`}>
      <div className="card-body">{children}</div>
    </div>
  )
}

export default Card
