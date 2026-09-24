import type { InputHTMLAttributes } from 'react'
import { formatarNumero, simboloDaMoeda } from '../../../lib/format.ts'
import FieldMessage from '../field-message/index.tsx'

export type CurrencyFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'type' | 'value' | 'onChange'
> & {
  label: string
  /** Valor em unidades da moeda (ex.: 1500.5). Nunca uma string formatada. */
  value: number
  onChange: (value: number) => void
  currency?: string
  locale?: string
  hint?: string
  error?: string
}

/**
 * Campo monetário: mostra o valor formatado pelo locale e devolve número.
 * Moeda e locale são props com padrão, para o componente não ficar preso ao real.
 */
function CurrencyField({
  label,
  value,
  onChange,
  currency = 'BRL',
  locale = 'pt-BR',
  hint,
  error,
  id,
  name,
  className = '',
  ...rest
}: CurrencyFieldProps) {
  const inputId = id ?? name
  const message = error ?? hint
  const texto = value ? formatarNumero(value, locale) : ''

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const digitos = event.target.value.replace(/\D/g, '')
    onChange(digitos ? Number(digitos) / 100 : 0)
  }

  return (
    <fieldset className="fieldset">
      <label className="fieldset-label" htmlFor={inputId}>
        {label}
      </label>
      <label className={`input w-full ${error ? 'input-error' : ''}`}>
        <span className="label">{simboloDaMoeda(locale, currency)}</span>
        <input
          id={inputId}
          name={name}
          type="text"
          inputMode="decimal"
          className={`tabular-nums ${className}`}
          value={texto}
          onChange={handleChange}
          aria-invalid={Boolean(error)}
          {...rest}
        />
      </label>
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default CurrencyField
