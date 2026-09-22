import type { SelectHTMLAttributes } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type SelectOption = {
  value: string
  label: string
  disabled?: boolean
}

export type SelectSize = 'sm' | 'md' | 'lg'

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  label: string
  options: SelectOption[]
  placeholder?: string
  hint?: string
  error?: string
  size?: SelectSize
}

const sizeClasses: Record<SelectSize, string> = {
  sm: 'select-sm',
  md: '',
  lg: 'select-lg',
}

function Select({
  label,
  options,
  placeholder,
  hint,
  error,
  size = 'md',
  id,
  name,
  className = '',
  ...rest
}: SelectProps) {
  const selectId = id ?? name
  const message = error ?? hint

  return (
    <fieldset className="fieldset">
      <label className="fieldset-label" htmlFor={selectId}>
        {label}
      </label>
      <select
        id={selectId}
        name={name}
        className={`select w-full ${sizeClasses[size]} ${error ? 'select-error' : ''} ${className}`}
        aria-invalid={Boolean(error)}
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default Select
