import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type IconButtonColor = 'default' | 'primary' | 'secondary' | 'neutral'
export type IconButtonVariant = 'solid' | 'outline' | 'ghost'
export type IconButtonSize = 'sm' | 'md' | 'lg'
export type IconButtonShape = 'square' | 'circle'

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Ícone de `components/icons`, já dimensionado (ex.: `<GridIcon />`). */
  icon: ReactNode
  /** Obrigatório: o botão só tem ícone, então o texto acessível vem daqui. */
  label: string
  color?: IconButtonColor
  variant?: IconButtonVariant
  size?: IconButtonSize
  shape?: IconButtonShape
}

const colorClasses: Record<IconButtonColor, Record<IconButtonVariant, string>> = {
  default: { solid: 'btn', outline: 'btn btn-outline', ghost: 'btn btn-ghost' },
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
  neutral: { solid: 'btn btn-neutral', outline: 'btn btn-outline btn-neutral', ghost: 'btn btn-ghost' },
}

const sizeClasses: Record<IconButtonSize, string> = {
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg',
}

const shapeClasses: Record<IconButtonShape, string> = {
  square: 'btn-square',
  circle: 'btn-circle',
}

function IconButton({
  icon,
  label,
  color = 'default',
  variant = 'ghost',
  size = 'md',
  shape = 'square',
  className = '',
  type = 'button',
  ...rest
}: IconButtonProps) {
  const classes = [colorClasses[color][variant], sizeClasses[size], shapeClasses[shape], className]
    .filter(Boolean)
    .join(' ')

  return (
    <button type={type} className={classes} aria-label={label} title={label} {...rest}>
      {icon}
    </button>
  )
}

export default IconButton
