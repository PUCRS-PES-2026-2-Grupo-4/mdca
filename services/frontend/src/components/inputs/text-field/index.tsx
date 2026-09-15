import type { InputHTMLAttributes } from 'react'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
}

function TextField({ label, className = '', ...props }: TextFieldProps) {
  return (
    <fieldset className="fieldset">
      <legend className="fieldset-legend text-xs font-semibold uppercase tracking-[0.14em] text-base-content/50">
        {label}
      </legend>
      <input className={`input w-full ${className}`} {...props} />
    </fieldset>
  )
}

export default TextField
