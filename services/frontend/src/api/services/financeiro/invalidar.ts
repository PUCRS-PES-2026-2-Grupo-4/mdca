import type { QueryClient } from '@tanstack/react-query'

/**
 * Qualquer escrita no financeiro mexe em mais de uma tela (lançamentos, visão geral,
 * pendências, orçamentos), então as mutations invalidam o domínio inteiro.
 * As referências (categorias, contas, parceiros, projetos) ficam de fora: não mudam
 * com um lançamento e são cacheadas por mais tempo.
 */
export function invalidarFinanceiro(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey }) => queryKey[0] === 'financeiro' && queryKey[1] !== 'referencias',
  })
}
