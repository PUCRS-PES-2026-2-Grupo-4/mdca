import type { TextareaHTMLAttributes } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  hint?: string
  error?: string
}

function Textarea({ label, hint, error, id, name, rows = 4, className = '', ...rest }: TextareaProps) {
  const textareaId = id ?? name
  const message = error ?? hint

  return (
    <fieldset className="fieldset">
      <label className="fieldset-label" htmlFor={textareaId}>
        {label}
      </label>
      <textarea
        id={textareaId}
        name={name}
        rows={rows}
        className={`textarea w-full ${error ? 'textarea-error' : ''} ${className}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default Textarea
