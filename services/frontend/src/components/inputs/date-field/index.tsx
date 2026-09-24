import type { ChangeEvent } from 'react'
import TextField, { type TextFieldProps } from '../text-field/index.tsx'

export type DateFieldProps = Omit<TextFieldProps, 'type' | 'value' | 'onChange'> & {
  /** Data em ISO (`aaaa-mm-dd`), que é o formato trafegado. */
  value: string
  onChange: (value: string) => void
}

/**
 * Campo de data sobre o `input type="date"`: o navegador exibe no formato do
 * locale do usuário e o componente sempre entrega/recebe ISO.
 */
function DateField({ value, onChange, ...rest }: DateFieldProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value)
  }

  return <TextField type="date" value={value} onChange={handleChange} {...rest} />
}

export default DateField
