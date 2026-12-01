import type { QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import { useToast } from './components/feedback/toast/toast-context.ts'
import { tratarFimDaSessao, type Roteador } from './sessao-encerrada.ts'

type Props = {
  router: Roteador
  queryClient: QueryClient
}

/**
 * Ouve o fim da sessão desta aba (`aoEncerrarSessao`) e trata com `tratarFimDaSessao`. Fica dentro
 * do `ToastProvider`, para avisar quando um formulário aberto é fechado.
 */
export function OuvinteDaSessao({ router, queryClient }: Props) {
  const { showToast } = useToast()

  useEffect(
    () =>
      aoEncerrarSessao(
        (motivo) => void tratarFimDaSessao(motivo, router, queryClient, (mensagem) => showToast(mensagem, 'warning')),
      ),
    [router, queryClient, showToast],
  )

  return null
}
