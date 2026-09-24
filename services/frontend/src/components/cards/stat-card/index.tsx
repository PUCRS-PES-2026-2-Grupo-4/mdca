import type { ReactNode } from 'react'

export type StatCardTone = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error'

export type StatCardProps = {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: StatCardTone
  icon?: ReactNode
}

const toneClasses: Record<StatCardTone, string> = {
  default: '',
  primary: 'text-primary',
  secondary: 'text-secondary',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
}

/** Indicador numérico, sobre o `stats` do daisyUI. */
function StatCard({ label, value, sub, tone = 'default', icon }: StatCardProps) {
  return (
    <div className="stats border border-base-300 bg-base-200">
      <div className="stat">
        {icon && <div className={`stat-figure ${toneClasses[tone]}`}>{icon}</div>}
        <div className="stat-title">{label}</div>
        <div className={`stat-value text-2xl tabular-nums ${toneClasses[tone]}`}>{value}</div>
        {sub && <div className="stat-desc">{sub}</div>}
      </div>
    </div>
  )
}

export default StatCard
