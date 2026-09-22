export type FieldMessageProps = {
  /** Texto de ajuda (estado normal) ou de erro (quando `error` é `true`). */
  message?: string
  error?: boolean
}

/**
 * Linha de ajuda/validação usada abaixo de campos de formulário.
 * Não decide sozinha quando é erro: quem chama passa `error`.
 */
function FieldMessage({ message, error = false }: FieldMessageProps) {
  if (!message) return null

  return (
    <p className={`label ${error ? 'text-error' : 'text-base-content/60'}`} role={error ? 'alert' : undefined}>
      {message}
    </p>
  )
}

export default FieldMessage
