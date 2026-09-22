import type { InputHTMLAttributes } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type TextFieldSize = 'sm' | 'md' | 'lg'

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  label: string
  hint?: string
  error?: string
  size?: TextFieldSize
}

const sizeClasses: Record<TextFieldSize, string> = {
  sm: 'input-sm',
  md: '',
  lg: 'input-lg',
}

function TextField({ label, hint, error, size = 'md', id, name, className = '', ...rest }: TextFieldProps) {
  const inputId = id ?? name
  const message = error ?? hint

  return (
    <fieldset className="fieldset">
      <label className="fieldset-label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        className={`input w-full ${sizeClasses[size]} ${error ? 'input-error' : ''} ${className}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default TextField
