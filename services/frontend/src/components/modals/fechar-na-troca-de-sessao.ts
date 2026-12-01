import { useEffect, useEffectEvent } from 'react'

type Aberto = {
  fechar: () => void
  /** Era um formulário (criar/editar)? Só então quem fecha avisa o usuário. */
  ehFormulario: () => boolean
}

const abertos = new Set<Aberto>()

/**
 * Fecha os modais abertos, porque outra aba entrou com outra sessão (`trocada`): o que estava
 * sendo preenchido era do usuário anterior. Devolve se algum deles era um formulário.
 */
export function fecharModaisAbertos(): boolean {
  let fechouFormulario = false
  for (const aberto of [...abertos]) {
    // Pergunta antes de fechar: depois o conteúdo do modal pode já ter saído da tela.
    if (aberto.ehFormulario()) fechouFormulario = true
    aberto.fechar()
  }

  return fechouFormulario
}

export type OpcoesDeFechar = {
  /** O modal está aberto agora. Padrão: `true`, para modais que só existem enquanto abertos. */
  aberto?: boolean
  /** É um formulário. Padrão: `true`. Uma função é consultada na hora de fechar. */
  formulario?: boolean | (() => boolean)
}

/**
 * Registra um modal para fechar quando a sessão é trocada em outra aba (`fecharModaisAbertos`).
 * O `Modal` já usa; modais feitos à mão chamam direto.
 */
export function useFecharNaTrocaDeSessao(fechar: () => void, { aberto = true, formulario = true }: OpcoesDeFechar = {}) {
  const fecharAgora = useEffectEvent(() => fechar())
  const ehFormulario = useEffectEvent(() => (typeof formulario === 'function' ? formulario() : formulario))

  useEffect(() => {
    if (!aberto) return

    const registro: Aberto = { fechar: () => fecharAgora(), ehFormulario: () => ehFormulario() }
    abertos.add(registro)

    return () => {
      abertos.delete(registro)
    }
  }, [aberto])
}
