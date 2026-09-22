import type { InputHTMLAttributes } from 'react'
import FieldMessage from '../field-message'

export type SwitchColor = 'default' | 'primary' | 'secondary'

export type SwitchProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> & {
  label: string
  hint?: string
  error?: string
  color?: SwitchColor
}

const colorClasses: Record<SwitchColor, string> = {
  default: '',
  primary: 'toggle-primary',
  secondary: 'toggle-secondary',
}

function Switch({ label, hint, error, color = 'default', id, name, className = '', ...rest }: SwitchProps) {
  const inputId = id ?? name
  const message = error ?? hint

  return (
    <div>
      <label className="label cursor-pointer justify-start gap-3" htmlFor={inputId}>
        <input
          id={inputId}
          name={name}
          type="checkbox"
          className={`toggle ${colorClasses[color]} ${className}`}
          aria-invalid={Boolean(error)}
          {...rest}
        />
        <span>{label}</span>
      </label>
      <FieldMessage message={message} error={Boolean(error)} />
    </div>
  )
}

export default Switch
