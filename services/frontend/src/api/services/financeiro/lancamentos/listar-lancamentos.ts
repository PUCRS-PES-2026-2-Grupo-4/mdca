import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import { paraNumero } from '../adaptadores.ts'
import type { TransactionSearchResponseDto } from '../contrato.ts'
import { paraLancamento } from './adaptar-lancamento.ts'
import type { BuscaDeLancamentos, FiltrosLancamentos } from './types.ts'

/**
 * GET /transactions/search — os lançamentos que casam com os filtros e as métricas
 * dos cards, calculadas pelo backend sobre esse mesmo conjunto.
 */
export async function listarLancamentos(
  filtros: FiltrosLancamentos = {},
  signal?: AbortSignal,
): Promise<BuscaDeLancamentos> {
  const resposta = await api.get<TransactionSearchResponseDto>('/financeiro/transactions/search', {
    query: {
      month: filtros.mes,
      from: filtros.de,
      to: filtros.ate,
      search: filtros.busca?.trim(),
      type: filtros.tipos,
      status: filtros.status,
      categoryId: filtros.categoriaIds,
      projectId: filtros.projetoIds,
    },
    signal,
  })

  return {
    lancamentos: resposta.transactions.map(paraLancamento),
    total: resposta.count,
    metricas: {
      entradas: paraNumero(resposta.metrics.income),
      saidas: paraNumero(resposta.metrics.expenses),
      saldo: paraNumero(resposta.metrics.balance),
      aReceber: paraNumero(resposta.metrics.receivable),
      aPagar: paraNumero(resposta.metrics.payable),
    },
  }
}

export function lancamentosQueryOptions(filtros: FiltrosLancamentos = {}) {
  return queryOptions({
    queryKey: ['financeiro', 'lancamentos', filtros] as const,
    queryFn: ({ signal }) => listarLancamentos(filtros, signal),
    // Ao trocar um filtro, a lista anterior fica na tela até a nova chegar.
    placeholderData: keepPreviousData,
  })
}
