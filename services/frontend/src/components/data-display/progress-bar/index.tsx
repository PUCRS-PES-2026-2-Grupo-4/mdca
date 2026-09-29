import type { ReactNode } from 'react'

export type ProgressBarColor = 'neutral' | 'primary' | 'secondary' | 'success' | 'warning' | 'error'
export type ProgressBarSize = 'xs' | 'sm' | 'md'

export type ProgressBarProps = {
  value: number
  max?: number
  color?: ProgressBarColor
  size?: ProgressBarSize
  /** Texto à esquerda, acima da barra. */
  label?: ReactNode
  /** Texto à direita, acima da barra (ex.: "72%" ou "R$ 36.000 de R$ 50.000"). */
  valueLabel?: ReactNode
  /** Rótulo acessível quando não há `label` visível. */
  ariaLabel?: string
}

const colorClasses: Record<ProgressBarColor, string> = {
  neutral: 'progress-neutral',
  primary: 'progress-primary',
  secondary: 'progress-secondary',
  success: 'progress-success',
  warning: 'progress-warning',
  error: 'progress-error',
}

const sizeClasses: Record<ProgressBarSize, string> = {
  xs: 'h-1',
  sm: 'h-2',
  md: 'h-3',
}

/** Barra de progresso com rótulo e valor. Quem usa decide a cor. */
function ProgressBar({
  value,
  max = 100,
  color = 'secondary',
  size = 'sm',
  label,
  valueLabel,
  ariaLabel,
}: ProgressBarProps) {
  const limitado = Math.max(0, Math.min(value, max))

  return (
    <div className="space-y-1.5">
      {(label || valueLabel) && (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          {label && <span className="truncate font-medium">{label}</span>}
          {valueLabel && <span className="shrink-0 tabular-nums text-base-content/70">{valueLabel}</span>}
        </div>
      )}
      <progress
        className={`progress w-full ${colorClasses[color]} ${sizeClasses[size]}`}
        value={limitado}
        max={max}
        aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
      />
    </div>
  )
}

export default ProgressBar
