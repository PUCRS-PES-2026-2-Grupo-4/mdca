import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './index.ts'

const TENTATIVAS_SEM_CONEXAO = 2

/** Por quanto tempo uma resposta vale sem perguntar de novo ao servidor. */
const VALIDADE_PADRAO = 5 * 60 * 1000

/**
 * Por quanto tempo uma resposta que nenhuma tela está usando fica guardada.
 * Precisa cobrir a maior validade (as referências do financeiro, 30 min): se o
 * cache fosse descartado antes, a validade longa não serviria de nada.
 */
const TEMPO_NO_CACHE = 30 * 60 * 1000

/**
 * Se o servidor respondeu com erro (4xx/5xx), repetir a mesma chamada não muda a
 * resposta e só atrasa a mensagem na tela. Só vale tentar de novo quando a
 * requisição nem chegou (rede fora, backend reiniciando).
 */
function tentarDeNovo(falhas: number, erro: unknown): boolean {
  if (erro instanceof ApiError && erro.status !== 0) return false

  return falhas < TENTATIVAS_SEM_CONEXAO
}

/**
 * A cota de requisições do backend é curta, então o padrão é reaproveitar:
 * - voltar a uma tela dentro da validade usa o cache, sem requisição;
 * - voltar à aba do navegador não recarrega nada;
 * - o que muda o dado são as mutations, que invalidam as chaves afetadas (`invalidar.ts`).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: tentarDeNovo,
      staleTime: VALIDADE_PADRAO,
      gcTime: TEMPO_NO_CACHE,
      refetchOnWindowFocus: false,
    },
  },
})
