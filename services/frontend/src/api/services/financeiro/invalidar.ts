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

/**
 * Orçamento não mexe em lançamentos nem em pendências: só aparece na própria tela e
 * no uso por projeto da visão geral.
 */
export function invalidarOrcamentos(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey }) =>
      queryKey[0] === 'financeiro' && (queryKey[1] === 'orcamentos' || queryKey[1] === 'visao-geral'),
  })
}

/** Anexo só aparece no detalhe do lançamento: os resumos das outras telas não o trazem. */
export function invalidarLancamentos(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: ['financeiro', 'lancamentos'] })
}
