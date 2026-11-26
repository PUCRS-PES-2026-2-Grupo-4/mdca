import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { URL_DO_DESAFIO } from '../../api/services/auth/solicitar-redefinicao.ts'
import { verificarCodigo } from '../../api/services/auth/verificar-codigo.ts'
import Button from '../../components/buttons/button/index.tsx'
import Captcha from '../../components/inputs/captcha/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import { formatarContagem, mensagemDeFalha, somenteDigitos, validarCodigo } from './fluxo.ts'
import { usePedirCodigo } from './use-pedir-codigo.ts'

type EtapaCodigoProps = {
  email: string
  /** Segundos até poder pedir outro código. */
  segundosParaReenviar: number
  onVerificado: (token: string) => void
  onReenviado: (email: string, aguardarSegundos: number) => void
  onAguardar: (email: string, aguardarSegundos: number) => void
  onTrocarEmail: () => void
}

/** Etapa 2: o código do e-mail. Reenviar exige esperar a contagem e resolver outro captcha. */
function EtapaCodigo({
  email,
  segundosParaReenviar,
  onVerificado,
  onReenviado,
  onAguardar,
  onTrocarEmail,
}: EtapaCodigoProps) {
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  const reenvio = usePedirCodigo({
    onEnviado: (destino, aguardarSegundos) => {
      setCodigo('')
      setErro('')
      setAviso('Enviamos um novo código. O anterior deixou de valer.')
      onReenviado(destino, aguardarSegundos)
    },
    onAguardar,
  })

  const verificacao = useMutation({
    mutationFn: verificarCodigo,
    onSuccess: onVerificado,
    onError: (falha) => setErro(mensagemDeFalha(falha)),
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const invalido = validarCodigo(codigo)
    setAviso('')
    setErro(invalido ?? '')
    if (invalido) return

    verificacao.mutate({ email, codigo })
  }

  function reenviar() {
    setAviso('')
    setErro('')
    reenvio.pedir(email)
  }

  const falha = erro || reenvio.erro

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="recuperar-codigo"
          label="Código"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          placeholder="000000"
          className="text-center font-mono text-lg tracking-[0.5em]"
          value={codigo}
          // Sem `maxLength`: o navegador cortaria um código colado com separador ("123 456")
          // antes de limpar. `somenteDigitos` já tira o que não é dígito e para nos 6.
          onChange={(event) => setCodigo(somenteDigitos(event.target.value))}
          autoFocus
        />

        {falha && (
          <p role="alert" className="text-center text-xs text-error">
            {falha}
          </p>
        )}
        {!falha && aviso && (
          <p role="status" className="text-center text-xs text-success">
            {aviso}
          </p>
        )}

        <Button type="submit" color="primary" block loading={verificacao.isPending}>
          Verificar código
        </Button>
      </form>

      <div className="space-y-3 border-t border-base-300 pt-4">
        {segundosParaReenviar > 0 ? (
          <Button type="button" variant="ghost" size="sm" block disabled>
            Reenviar em {formatarContagem(segundosParaReenviar)}
          </Button>
        ) : (
          <>
            <p className="text-xs text-base-content/60">Não chegou? Confirme que você não é um robô para pedir outro.</p>
            <Captcha key={reenvio.versaoDoCaptcha} challengeUrl={URL_DO_DESAFIO} onChange={reenvio.setCaptcha} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              block
              disabled={!reenvio.captcha}
              loading={reenvio.enviando}
              onClick={reenviar}
            >
              Reenviar código
            </Button>
          </>
        )}

        <Button type="button" variant="ghost" size="sm" block onClick={onTrocarEmail}>
          Usar outro e-mail
        </Button>
      </div>
    </div>
  )
}

export default EtapaCodigo
