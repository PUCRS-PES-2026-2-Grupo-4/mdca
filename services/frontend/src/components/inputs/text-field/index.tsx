import { useId, type InputHTMLAttributes } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type TextFieldSize = 'sm' | 'md' | 'lg'

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'list'> & {
  label: string
  hint?: string
  error?: string
  size?: TextFieldSize
  /** Valores sugeridos enquanto digita (`<datalist>`); o campo continua aceitando texto livre. */
  suggestions?: string[]
}

const sizeClasses: Record<TextFieldSize, string> = {
  sm: 'input-sm',
  md: '',
  lg: 'input-lg',
}

function TextField({ label, hint, error, size = 'md', suggestions, id, name, className = '', ...rest }: TextFieldProps) {
  const inputId = id ?? name
  const listId = `${useId()}-sugestoes`
  const message = error ?? hint
  const temSugestoes = suggestions !== undefined && suggestions.length > 0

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
        list={temSugestoes ? listId : undefined}
        {...rest}
      />
      {temSugestoes && (
        <datalist id={listId}>
          {suggestions.map((sugestao) => (
            <option key={sugestao} value={sugestao} />
          ))}
        </datalist>
      )}
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default TextField
