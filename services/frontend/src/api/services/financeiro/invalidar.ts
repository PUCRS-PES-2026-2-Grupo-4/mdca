import type { QueryClient } from '@tanstack/react-query'

/**
 * O detalhe fechado sai do cache em vez de só ficar velho: reaberto, mostraria o lançamento de
 * antes da escrita até a nova busca terminar. Sem cache, reabre com o carregamento ou com o
 * lançamento da lista, já recarregada. O detalhe aberto continua no cache e busca de novo.
 */
function esquecerDetalhesFechados(queryClient: QueryClient) {
  queryClient.removeQueries({ queryKey: ['financeiro', 'lancamentos', 'detalhe'], type: 'inactive' })
}

/**
 * Qualquer escrita no financeiro mexe em mais de uma tela (lançamentos, visão geral,
 * pendências, orçamentos), então as mutations invalidam o domínio inteiro.
 * As referências (categorias, contas, parceiros, projetos) ficam de fora: não mudam
 * com um lançamento e são cacheadas por mais tempo.
 */
export function invalidarFinanceiro(queryClient: QueryClient): Promise<void> {
  esquecerDetalhesFechados(queryClient)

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
  esquecerDetalhesFechados(queryClient)

  return queryClient.invalidateQueries({ queryKey: ['financeiro', 'lancamentos'] })
}
