import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { esperaDoErro, solicitarRedefinicao } from '../../api/services/auth/solicitar-redefinicao.ts'
import { mensagemDeFalha } from './fluxo.ts'

type Opcoes = {
  /** 202: o servidor aceitou e diz quanto esperar até o próximo pedido. */
  onEnviado: (email: string, aguardarSegundos: number) => void
  /** 429: pedido antes da hora. */
  onAguardar: (email: string, aguardarSegundos: number) => void
}

/**
 * Pedido de código com captcha, usado no primeiro envio e no reenvio. Guarda o payload do
 * captcha e troca a `key` do widget depois de cada resposta: o payload vale um pedido só.
 */
export function usePedirCodigo({ onEnviado, onAguardar }: Opcoes) {
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [versaoDoCaptcha, setVersaoDoCaptcha] = useState(0)
  const [erro, setErro] = useState('')

  const pedido = useMutation({
    mutationFn: solicitarRedefinicao,
    onSuccess: (resposta, { email }) => onEnviado(email, resposta.aguardarSegundos),
    onError: (falha, { email }) => {
      const segundos = esperaDoErro(falha)
      if (segundos === null) return setErro(mensagemDeFalha(falha))

      onAguardar(email, segundos)
    },
    onSettled: () => {
      setCaptcha(null)
      setVersaoDoCaptcha((versao) => versao + 1)
    },
  })

  function pedir(email: string) {
    if (!captcha) return

    setErro('')
    pedido.mutate({ email, captcha })
  }

  return { captcha, setCaptcha, versaoDoCaptcha, erro, setErro, pedir, enviando: pedido.isPending }
}
