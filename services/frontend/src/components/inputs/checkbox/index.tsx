import type { InputHTMLAttributes } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type CheckboxColor = 'default' | 'primary' | 'secondary'

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> & {
  label: string
  hint?: string
  error?: string
  color?: CheckboxColor
}

const colorClasses: Record<CheckboxColor, string> = {
  default: '',
  primary: 'checkbox-primary',
  secondary: 'checkbox-secondary',
}

function Checkbox({ label, hint, error, color = 'default', id, name, className = '', ...rest }: CheckboxProps) {
  const inputId = id ?? name
  const message = error ?? hint

  return (
    <div>
      <label className="label cursor-pointer justify-start gap-3" htmlFor={inputId}>
        <input
          id={inputId}
          name={name}
          type="checkbox"
          className={`checkbox ${colorClasses[color]} ${error ? 'checkbox-error' : ''} ${className}`}
          aria-invalid={Boolean(error)}
          {...rest}
        />
        <span>{label}</span>
      </label>
      <FieldMessage message={message} error={Boolean(error)} />
    </div>
  )
}

export default Checkbox
