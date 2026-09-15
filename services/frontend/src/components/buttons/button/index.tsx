import type { ButtonHTMLAttributes } from 'react'

type ButtonColor = 'default' | 'primary' | 'secondary' | 'neutral'

const colorClass: Record<ButtonColor, string> = {
  default: '',
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  neutral: 'btn-neutral',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  color?: ButtonColor
  block?: boolean
}

function Button({ color = 'default', block = false, className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn ${colorClass[color]} ${block ? 'btn-block' : ''} ${className}`}
      {...props}
    />
  )
}

export default Button
