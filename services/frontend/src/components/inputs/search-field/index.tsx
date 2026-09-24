import type { InputHTMLAttributes } from 'react'

export type SearchFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'type' | 'value' | 'onChange'
> & {
  value: string
  onChange: (value: string) => void
  /** Rótulo acessível; a barra de filtros não mostra label visível. */
  ariaLabel?: string
  className?: string
}

/** Campo de busca com ícone e botão de limpar. Controlado. */
function SearchField({
  value,
  onChange,
  ariaLabel = 'Buscar',
  placeholder = 'Buscar',
  className = '',
  ...rest
}: SearchFieldProps) {
  return (
    <label className={`input input-sm ${className}`}>
      <span aria-hidden="true" className="opacity-50">
        ⌕
      </span>
      <input
        type="search"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...rest}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpar busca"
          className="cursor-pointer opacity-50 transition-opacity hover:opacity-100"
        >
          ✕
        </button>
      )}
    </label>
  )
}

export default SearchField
