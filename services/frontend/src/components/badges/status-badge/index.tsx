import type { ReactNode } from 'react'

export type StatusBadgeColor = 'neutral' | 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info'
export type StatusBadgeVariant = 'solid' | 'soft' | 'outline'

export type StatusBadgeProps = {
  label: ReactNode
  color?: StatusBadgeColor
  variant?: StatusBadgeVariant
}

// A página decide a cor (ex.: mapear "atrasado" -> "error"); o badge não
// conhece nenhum status de domínio, só recebe a cor já resolvida.
const classesByColor: Record<StatusBadgeColor, Record<StatusBadgeVariant, string>> = {
  neutral: {
    solid: 'badge badge-neutral',
    soft: 'badge badge-neutral badge-soft',
    outline: 'badge badge-neutral badge-outline',
  },
  primary: {
    solid: 'badge badge-primary',
    soft: 'badge badge-primary badge-soft',
    outline: 'badge badge-primary badge-outline',
  },
  secondary: {
    solid: 'badge badge-secondary',
    soft: 'badge badge-secondary badge-soft',
    outline: 'badge badge-secondary badge-outline',
  },
  success: {
    solid: 'badge badge-success',
    soft: 'badge badge-success badge-soft',
    outline: 'badge badge-success badge-outline',
  },
  warning: {
    solid: 'badge badge-warning',
    soft: 'badge badge-warning badge-soft',
    outline: 'badge badge-warning badge-outline',
  },
  error: {
    solid: 'badge badge-error',
    soft: 'badge badge-error badge-soft',
    outline: 'badge badge-error badge-outline',
  },
  info: {
    solid: 'badge badge-info',
    soft: 'badge badge-info badge-soft',
    outline: 'badge badge-info badge-outline',
  },
}

function StatusBadge({ label, color = 'neutral', variant = 'soft' }: StatusBadgeProps) {
  return <span className={classesByColor[color][variant]}>{label}</span>
}

export default StatusBadge
