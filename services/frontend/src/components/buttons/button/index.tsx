import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonColor = 'default' | 'primary' | 'secondary' | 'neutral'
export type ButtonVariant = 'solid' | 'outline' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  color?: ButtonColor
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
  loading?: boolean
  children: ReactNode
}

// Classes completas por combinação: o Tailwind não gera classes montadas
// por concatenação (ex.: `btn-${color}`), então cada par fica explícito aqui.
const colorClasses: Record<ButtonColor, Record<ButtonVariant, string>> = {
  default: {
    solid: 'btn',
    outline: 'btn btn-outline',
    ghost: 'btn btn-ghost',
  },
  primary: {
    solid: 'btn btn-primary',
    outline: 'btn btn-outline btn-primary',
    ghost: 'btn btn-ghost text-primary',
  },
  secondary: {
    solid: 'btn btn-secondary',
    outline: 'btn btn-outline btn-secondary',
    ghost: 'btn btn-ghost text-secondary',
  },
  neutral: {
    solid: 'btn btn-neutral',
    outline: 'btn btn-outline btn-neutral',
    ghost: 'btn btn-ghost',
  },
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg',
}

function Button({
  color = 'default',
  variant = 'solid',
  size = 'md',
  block = false,
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const classes = [colorClasses[color][variant], sizeClasses[size], block ? 'btn-block' : '', className]
    .filter(Boolean)
    .join(' ')

  return (
    <button className={classes} disabled={disabled || loading} {...rest}>
      {loading && <span className="loading loading-spinner loading-sm" aria-hidden="true" />}
      {children}
    </button>
  )
}

export default Button
