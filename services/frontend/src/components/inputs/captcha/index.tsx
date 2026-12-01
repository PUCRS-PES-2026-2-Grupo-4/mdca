// Registra o <altcha-widget> (Web Component) e os tipos JSX dele para o React 19.
// Mexe em `customElements` ao ser importado: os testes (Node) não importam este arquivo.
import 'altcha'
import { useEffect, useEffectEvent, useRef } from 'react'

/** Textos do widget em pt-BR (atributo `strings`); o que faltar fica com o padrão do ALTCHA. */
const TEXTOS = JSON.stringify({
  ariaLinkLabel: 'Visitar altcha.org',
  enterCode: 'Digite o código',
  enterCodeAria: 'Digite o código que você ouve. Pressione Espaço para ouvir o áudio.',
  error: 'Falha na verificação. Tente de novo.',
  expired: 'A verificação expirou. Tente de novo.',
  footer: 'Protegido por <a href="https://altcha.org/" target="_blank" rel="noopener">ALTCHA</a>',
  getAudioChallenge: 'Ouvir o desafio em áudio',
  label: 'Não sou um robô',
  loading: 'Carregando...',
  reload: 'Recarregar',
  verify: 'Verificar',
  verificationRequired: 'Confirme que você não é um robô.',
  verified: 'Verificado',
  verifying: 'Verificando...',
  waitAlert: 'Verificando... aguarde.',
})

/** Cores do widget a partir do tema do daisyUI, para acompanhar claro/escuro. */
const ESTILO = {
  '--altcha-color-base': 'var(--color-base-100)',
  '--altcha-color-border': 'var(--color-base-300)',
  '--altcha-color-text': 'var(--color-base-content)',
  '--altcha-color-border-focus': 'var(--color-primary)',
  '--altcha-color-error-text': 'var(--color-error)',
  '--altcha-border-radius': 'var(--radius-field)',
  '--altcha-max-width': '100%',
}

export type CaptchaProps = {
  /** Endpoint que devolve o desafio ALTCHA (protocolo clássico: `algorithm`, `challenge`, `maxnumber`, `salt`, `signature`). */
  challengeUrl: string
  /** Recebe o payload (base64) quando o desafio é resolvido, e `null` em qualquer outro estado. */
  onChange: (payload: string | null) => void
  className?: string
}

/**
 * Captcha sem imagem (ALTCHA): o navegador resolve uma prova de trabalho depois do clique
 * em "Não sou um robô". O payload vale para um pedido só: para resolver de novo, remonte o
 * componente com outra `key`.
 */
function Captcha({ challengeUrl, onChange, className = '' }: CaptchaProps) {
  const widget = useRef<HTMLElement>(null)
  const avisar = useEffectEvent((payload: string | null) => onChange(payload))

  useEffect(() => {
    const elemento = widget.current
    if (!elemento) return

    const aoMudarDeEstado = (evento: Event) => {
      const { state, payload } = (evento as AltchaStateChangeEvent).detail
      avisar(state === 'verified' && payload ? payload : null)
    }

    elemento.addEventListener('statechange', aoMudarDeEstado)
    return () => elemento.removeEventListener('statechange', aoMudarDeEstado)
  }, [])

  return (
    <div className={className}>
      <altcha-widget ref={widget} challengeurl={challengeUrl} strings={TEXTOS} hidefooter style={ESTILO} />
    </div>
  )
}

export default Captcha
