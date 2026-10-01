import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './index.ts'

const TENTATIVAS_SEM_CONEXAO = 2

/**
 * Se o servidor respondeu com erro (4xx/5xx), repetir a mesma chamada não muda a
 * resposta e só atrasa a mensagem na tela. Só vale tentar de novo quando a
 * requisição nem chegou (rede fora, backend reiniciando).
 */
function tentarDeNovo(falhas: number, erro: unknown): boolean {
  if (erro instanceof ApiError && erro.status !== 0) return false

  return falhas < TENTATIVAS_SEM_CONEXAO
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: tentarDeNovo },
  },
})
