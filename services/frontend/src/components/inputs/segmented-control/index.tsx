import type { ReactNode } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type SegmentedOption = {
  value: string
  label: string
  icon?: ReactNode
}

export type SegmentedControlSize = 'sm' | 'md' | 'lg'

export type SegmentedControlColor = 'default' | 'primary' | 'secondary'

export type SegmentedControlProps = {
  /** Nome do grupo de rádios; obrigatório para o teclado navegar entre as opções. */
  name: string
  options: SegmentedOption[]
  value: string
  onChange: (value: string) => void
  label?: string
  size?: SegmentedControlSize
  color?: SegmentedControlColor
  hint?: string
  error?: string
}

const sizeClasses: Record<SegmentedControlSize, string> = {
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg',
}

const selectedClasses: Record<SegmentedControlColor, string> = {
  default: 'btn-active',
  primary: 'btn-primary',
  secondary: 'btn-secondary',
}

/**
 * Escolha única entre poucas opções, sobre o `join` do daisyUI. São rádios de
 * verdade: funcionam por teclado e dentro de um `form`.
 */
function SegmentedControl({
  name,
  options,
  value,
  onChange,
  label,
  size = 'md',
  color = 'default',
  hint,
  error,
}: SegmentedControlProps) {
  const message = error ?? hint

  return (
    <fieldset className="fieldset">
      {label && <legend className="fieldset-label">{label}</legend>}
      <div className="join">
        {options.map((option) => (
          <label
            key={option.value}
            className={`join-item btn ${sizeClasses[size]} ${
              value === option.value ? selectedClasses[color] : ''
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.icon}
            {option.label}
          </label>
        ))}
      </div>
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default SegmentedControl
