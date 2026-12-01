import { useState, type FormEvent } from 'react'
import { URL_DO_DESAFIO } from '../../api/services/auth/solicitar-redefinicao.ts'
import Button from '../../components/buttons/button/index.tsx'
import Captcha from '../../components/inputs/captcha/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import { formatarContagem, validarEmail } from './fluxo.ts'
import { usePedirCodigo } from './use-pedir-codigo.ts'

type EtapaEmailProps = {
  /** O e-mail do último pedido, quando o usuário volta para trocá-lo. */
  emailInicial: string
  /** Segundos até o servidor aceitar outro pedido para o e-mail digitado. */
  segundosDeEspera: (email: string) => number
  onEnviado: (email: string, aguardarSegundos: number) => void
  onAguardar: (email: string, aguardarSegundos: number) => void
  /** Para quem já recebeu um código e só precisa digitá-lo. */
  onJaTenhoCodigo: (email: string) => void
}

/** Etapa 1: e-mail e captcha. */
function EtapaEmail({ emailInicial, segundosDeEspera, onEnviado, onAguardar, onJaTenhoCodigo }: EtapaEmailProps) {
  const [email, setEmail] = useState(emailInicial)
  const [erroDoEmail, setErroDoEmail] = useState('')
  const { captcha, setCaptcha, versaoDoCaptcha, erro, pedir, enviando } = usePedirCodigo({ onEnviado, onAguardar })
  const espera = segundosDeEspera(email)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const invalido = validarEmail(email)
    setErroDoEmail(invalido ?? '')
    if (invalido || espera > 0) return

    pedir(email.trim())
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <TextField
        id="recuperar-email"
        label="E-mail"
        type="email"
        autoComplete="email"
        placeholder="usuario@empresa.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={erroDoEmail || undefined}
        autoFocus
      />

      <Captcha key={versaoDoCaptcha} challengeUrl={URL_DO_DESAFIO} onChange={setCaptcha} />

      {espera > 0 ? (
        <p role="alert" className="text-center text-xs text-warning">
          Já pedimos um código para este e-mail. Você pode pedir outro em {formatarContagem(espera)}.
        </p>
      ) : (
        erro && (
          <p role="alert" className="text-center text-xs text-error">
            {erro}
          </p>
        )
      )}

      <Button type="submit" color="primary" block loading={enviando} disabled={!captcha || espera > 0}>
        Enviar código
      </Button>

      {espera > 0 && (
        <Button type="button" variant="ghost" size="sm" block onClick={() => onJaTenhoCodigo(email)}>
          Já tenho um código
        </Button>
      )}
    </form>
  )
}

export default EtapaEmail
